"""End-to-end smoke test against a running Proofolio server.

Usage: python scripts/smoke_e2e.py
Target: PROOFOLIO_SMOKE_BASE (default http://127.0.0.1:8000)

This script creates smoke-* users/certificates in the target database, so point
it at a development or test server only, never at real user data.
"""
import base64
import json
import os
import sys
import uuid

import httpx

BASE = os.environ.get("PROOFOLIO_SMOKE_BASE", "http://127.0.0.1:8000").rstrip("/")
PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
)
results = []


def check(name, cond, extra=""):
    results.append((name, bool(cond), extra))
    print(("PASS " if cond else "FAIL ") + name + (f" :: {extra}" if extra and not cond else ""))


def main():
    anon = httpx.Client(base_url=BASE, timeout=60.0)
    # Frontend + health
    root = anon.get("/")
    check("SPA root serves built frontend", root.status_code == 200 and "<div id=\"root\">" in root.text)
    spa = anon.get("/p/aisha-rahman-demo")
    check("SPA fallback on deep link", spa.status_code == 200 and "<div id=\"root\">" in spa.text)
    health = anon.get("/api/health").json()
    check("health ok", health["status"] == "ok" and health["database"]["connected"] and health["storage"]["ready"], str(health))

    # Demo login
    demo = httpx.Client(base_url=BASE, timeout=60.0)
    r = demo.post("/api/auth/demo-login")
    check("demo login", r.status_code == 200 and r.json()["is_demo"] is True, r.text[:200])
    check("session cookie httpOnly", "httponly" in r.headers.get("set-cookie", "").lower(), r.headers.get("set-cookie", ""))

    dash = demo.get("/api/dashboard")
    check("dashboard", dash.status_code == 200 and dash.json()["stats"]["total_certificates"] >= 7, dash.text[:200])
    certs = demo.get("/api/certificates").json()
    check("certificates list >= 7", certs["total"] >= 7, str(certs["total"]))
    skills = demo.get("/api/skills").json()
    check("skills >= 29", skills["total"] >= 29, str(skills["total"]))
    roles = demo.get("/api/career/roles").json()
    check("roles == 6", len(roles) == 6)
    analysis = demo.post("/api/career/analyze", json={"role_slug": "full-stack-developer"})
    body = analysis.json()
    check("career analyze formula", analysis.status_code == 200 and body["required_count"] > 0 and 0 <= body["coverage"] <= 100, analysis.text[:300])
    check("career evidenced+missing == required", len(body["evidenced"]) + len(body["missing"]) == body["required_count"])

    portfolio = demo.get("/api/portfolio").json()
    check("demo portfolio slug", portfolio["slug"] == "aisha-rahman-demo", portfolio.get("slug"))
    public = anon.get("/api/portfolio/public/aisha-rahman-demo")
    pbody = public.json()
    check("public portfolio", public.status_code == 200 and pbody["slug"] == "aisha-rahman-demo" and "email" not in json.dumps(pbody), public.text[:200])
    check("public portfolio has certs", len(pbody["certificates"]) >= 1)
    first_cert = pbody["certificates"][0]
    furl = anon.get(f"/api/portfolio/public/aisha-rahman-demo/certificates/{first_cert['id']}/file-url")
    check("public signed file url", furl.status_code == 200, furl.text[:200])
    if furl.status_code == 200:
        file_resp = anon.get(furl.json()["url"])
        check("public file downloads", file_resp.status_code == 200 and len(file_resp.content) > 0)
        bad = anon.get(furl.json()["url"] + "tampered")
        check("tampered signed url rejected", bad.status_code in (401, 403, 404), str(bad.status_code))

    # Private endpoints unauthenticated
    check("certificates require auth", anon.get("/api/certificates").status_code == 401)
    check("dashboard requires auth", anon.get("/api/dashboard").status_code == 401)

    # Resume: generate + export
    confirmed = [c for c in certs["items"] if c["verification_status"] in ("student_confirmed", "issuer_verified")]
    check("demo has confirmed certs", len(confirmed) >= 1)
    ids = [c["id"] for c in confirmed[:3]]
    gen = demo.post("/api/resume/generate", json={"certificate_ids": ids, "role_slug": "full-stack-developer"})
    rdata = gen.json()
    check("resume generate", gen.status_code == 200 and len(rdata["achievements"]) == len(ids) and rdata["summary"], gen.text[:200])
    if gen.status_code == 200:
        doc = {
            "generated_by": rdata["generated_by"],
            "summary": rdata["summary"],
            "achievements": [{"certificate_id": a["certificate_id"], "title": a["title"], "organization": a["organization"], "issue_date": a["issue_date"], "bullet": a["bullet"]} for a in rdata["achievements"]],
            "skills": rdata["skills"],
        }
        exp = demo.post("/api/resume/export", json={"certificate_ids": ids, "role_slug": "full-stack-developer", "resume": doc})
        check("resume export PDF", exp.status_code == 200 and exp.content[:5] == b"%PDF-" and "application/pdf" in exp.headers.get("content-type", ""), f"{exp.status_code} {exp.text[:200]}")
        # unconfirmed not eligible check: pick an unconfirmed cert from locker if exists
        unconfirmed = [c for c in certs["items"] if c["verification_status"] not in ("student_confirmed", "issuer_verified") and c["id"] not in ids]
        if unconfirmed:
            bad_resume = demo.post("/api/resume/generate", json={"certificate_ids": [unconfirmed[0]["id"]]})
            check("unconfirmed cert rejected for resume", bad_resume.status_code in (400, 422), str(bad_resume.status_code))

    # Public portfolio slug enumeration: private or unknown -> 404
    check("unknown public slug 404", anon.get("/api/portfolio/public/definitely-not-a-real-slug-xyz").status_code == 404)
    bad_slug = demo.put("/api/portfolio", json={"slug": "Bad Slug!", "headline": "", "bio": "", "is_public": False, "certificate_ids": []})
    check("invalid slug rejected 422", bad_slug.status_code == 422, str(bad_slug.status_code))
    check("invalid slug error shape", bad_slug.json()["detail"]["code"] == "validation_error", bad_slug.text[:200])

    # Fresh user flow
    fresh = httpx.Client(base_url=BASE, timeout=60.0)
    email = f"smoke-{uuid.uuid4().hex[:8]}@example.com"
    reg = fresh.post("/api/auth/register", json={"full_name": "Smoke Tester", "email": email, "password": "SmokePass123!"})
    check("register fresh user", reg.status_code == 201, reg.text[:200])
    me = fresh.get("/api/auth/me").json()
    check("me matches", me["email"] == email and me["is_demo"] is False)
    check("fresh locker empty", fresh.get("/api/certificates").json()["total"] == 0)
    bad_login = httpx.post(f"{BASE}/api/auth/login", json={"email": email, "password": "wrongpassword"})
    check("bad login 401", bad_login.status_code == 401, str(bad_login.status_code))

    up = fresh.post(
        "/api/certificates",
        files={"file": ("smoke-cert.png", PNG, "image/png")},
        data={"title": "", "organization": "", "category": "", "issue_date": "", "description": ""},
    )
    check("upload png", up.status_code == 201, up.text[:300])
    cert = up.json()
    cid = cert["id"]
    dup = fresh.post("/api/certificates", files={"file": ("smoke-cert-2.png", PNG, "image/png")})
    check("duplicate detection 409", dup.status_code == 409 and dup.json()["detail"]["code"] == "duplicate_file" and dup.json()["detail"].get("existing_certificate_id") == cid, dup.text[:300])
    proc = fresh.post(f"/api/certificates/{cid}/process")
    pj = proc.json()
    check("process returns manual fallback without OCR", proc.status_code == 200 and pj["extraction_status"] == "manual_required" and pj["ai_status"] == "manual_fallback" and pj["manual_required"] is True, proc.text[:300])

    signed = fresh.get(f"/api/certificates/{cid}/file-url")
    check("signed file-url", signed.status_code == 200, signed.text[:200])
    dl = fresh.get(signed.json()["url"])
    check("owner downloads own private file", dl.status_code == 200 and dl.content == PNG)
    signed_url = signed.json()["url"]
    check("signed url is time-limited token", "token=" in signed_url)
    no_token = anon.get(signed_url.split("?")[0])
    check("file without signed token rejected", no_token.status_code in (401, 403, 404, 422), str(no_token.status_code))
    anon_dl = httpx.get(BASE + signed_url)
    check("signed url is bearer (works for recipients)", anon_dl.status_code == 200)
    other = httpx.Client(base_url=BASE, timeout=60.0)
    other.post("/api/auth/register", json={"full_name": "Other Person", "email": f"other-{uuid.uuid4().hex[:8]}@example.com", "password": "OtherPass123!"})
    check("other user cannot read cert 404", other.get(f"/api/certificates/{cid}").status_code == 404)
    check("other user cannot get file-url 404", other.get(f"/api/certificates/{cid}/file-url").status_code == 404)
    check("other user cannot delete 404", other.delete(f"/api/certificates/{cid}").status_code == 404)

    conf = fresh.put(
        f"/api/certificates/{cid}",
        json={
            "title": "Smoke Test Certificate",
            "organization": "Smoke University",
            "category": "Workshop",
            "issue_date": "2026-01-15",
            "description": "A test workshop certificate.",
            "skills": ["Python", "SQL"],
            "confirm": True,
        },
    )
    cj = conf.json()
    check("confirm cert", conf.status_code == 200 and cj["verification_status"] == "student_confirmed" and cj["data_source"] in ("manual", "ai_confirmed"), conf.text[:300])
    skill_names = sorted(s["name"] for s in cj["skills"])
    check("skills attached", skill_names == ["Python", "SQL"], str(skill_names))

    # private portfolio + certificate -> still 404 publicly
    pf = fresh.put("/api/portfolio", json={"slug": f"smoke-{email.split('@')[0]}", "headline": "Smoke headline", "bio": "Smoke bio", "is_public": False, "certificate_ids": [cid]})
    pf_body = pf.json()
    check("portfolio saved private", pf.status_code == 200 and pf_body["is_public"] is False, pf.text[:300])
    slug = pf_body["slug"]
    check("private portfolio 404 public", anon.get(f"/api/portfolio/public/{slug}").status_code == 404)
    pub = fresh.patch(f"/api/certificates/{cid}/visibility", json={"is_public": True})
    check("cert visibility public", pub.status_code == 200 and pub.json()["is_public"] is True, pub.text[:200])
    pf2 = fresh.put("/api/portfolio", json={"slug": slug, "headline": "Smoke headline", "bio": "Smoke bio", "is_public": True, "certificate_ids": [cid]})
    check("portfolio published", pf2.status_code == 200 and pf2.json()["is_public"] is True, pf2.text[:300])
    pub_pf = anon.get(f"/api/portfolio/public/{slug}")
    check("public portfolio visible", pub_pf.status_code == 200 and len(pub_pf.json()["certificates"]) == 1 and pub_pf.json()["certificates"][0]["title"] == "Smoke Test Certificate", pub_pf.text[:300])
    check("public portfolio hides email", email not in pub_pf.text)
    check("slug taken 409", other.put("/api/portfolio", json={"slug": slug, "headline": "", "bio": "", "is_public": False, "certificate_ids": []}).status_code == 409)
    check("foreign cert rejected 400", other.put("/api/portfolio", json={"slug": "other-person-x", "headline": "", "bio": "", "is_public": False, "certificate_ids": [cid]}).status_code == 400)

    # profile + password + logout
    prof = fresh.put("/api/profile", json={"full_name": "Smoke Tester", "headline": "QA", "bio": "", "university": "U", "degree": "BSc", "graduation_year": 2027, "location": "Lagos", "phone": "", "linkedin_url": "", "github_url": "", "target_role_slug": "data-analyst"})
    check("profile update", prof.status_code == 200 and prof.json()["target_role_slug"] == "data-analyst", prof.text[:300])
    badprof = fresh.put("/api/profile", json={"github_url": "javascript:alert(1)"})
    check("bad URL rejected 422", badprof.status_code == 422, str(badprof.status_code))
    ch = fresh.post("/api/auth/change-password", json={"current_password": "SmokePass123!", "new_password": "SmokePass456!"})
    check("change password", ch.status_code == 200, ch.text[:200])
    fresh.post("/api/auth/logout")
    check("old password rejected after change", httpx.post(f"{BASE}/api/auth/login", json={"email": email, "password": "SmokePass123!"}).status_code == 401)
    relog = httpx.Client(base_url=BASE, timeout=60.0)
    check("new password works", relog.post("/api/auth/login", json={"email": email, "password": "SmokePass456!"}).status_code == 200)

    # delete cert (cleanup) -> file should be gone
    dele = relog.delete(f"/api/certificates/{cid}")
    check("delete cert 204", dele.status_code == 204, str(dele.status_code))
    check("deleted cert 404", relog.get(f"/api/certificates/{cid}").status_code == 404)
    check("deleted file token rejected", anon.get(signed_url).status_code in (401, 403, 404), "deleted file still served")
    reupload = relog.post("/api/certificates", files={"file": ("smoke-cert-3.png", PNG, "image/png")})
    check("delete frees duplicate hash", reupload.status_code == 201, reupload.text[:200])

    # docs + openapi
    check("/docs available", anon.get("/docs").status_code == 200)
    check("unknown api 404 shape", anon.get("/api/nope").json()["detail"]["code"] == "not_found")

    failed = [r for r in results if not r[1]]
    print(f"\n{len(results) - len(failed)}/{len(results)} checks passed")
    if failed:
        sys.exit(1)


if __name__ == "__main__":
    main()
