import io
import uuid

from pypdf import PdfReader

from helpers import register, upload_and_confirm, upload_pdf


def _portfolio_payload(slug: str, cert_ids: list[str], is_public: bool = True, **overrides):
    payload = {
        "slug": slug,
        "headline": "Student portfolio headline",
        "bio": "Short factual bio.",
        "is_public": is_public,
        "certificate_ids": cert_ids,
    }
    payload.update(overrides)
    return payload


def test_portfolio_public_visibility_and_documents(client, fresh_client):
    register(client, "Portfolio Owner")
    default = client.get("/api/portfolio").json()
    assert default["slug"].startswith("portfolio-owner")
    assert default["is_public"] is False
    assert default["certificates"] == []

    visible = upload_and_confirm(client, "Public React Certificate", skills=["React", "Node.js"])
    hidden = upload_and_confirm(client, "Private Draft Certificate", skills=["SQL"])
    client.patch(f"/api/certificates/{visible['id']}/visibility", json={"is_public": True})

    slug = f"portfolio-{uuid.uuid4().hex[:8]}"
    saved = client.put("/api/portfolio", json=_portfolio_payload(slug, [visible["id"], hidden["id"]]))
    assert saved.status_code == 200, saved.text
    saved_body = saved.json()
    assert saved_body["is_public"] is True
    assert saved_body["slug"] == slug
    assert [c["id"] for c in saved_body["certificates"]] == [visible["id"], hidden["id"]]

    public = fresh_client.get(f"/api/portfolio/public/{slug}")
    assert public.status_code == 200, public.text
    body = public.json()
    assert body["full_name"] == "Portfolio Owner"
    assert body["headline"] == "Student portfolio headline"
    assert "email" not in body
    assert [cert["id"] for cert in body["certificates"]] == [visible["id"]]
    assert {skill["name"] for skill in body["skills"]} == {"React", "Node.js"}
    assert all(skill["certificate_count"] == 1 for skill in body["skills"])
    assert body["certificates"][0]["verification_status"] == "student_confirmed"
    assert "not" in body["disclaimer"].lower() and "issuer" in body["disclaimer"].lower()

    file_url = fresh_client.get(f"/api/portfolio/public/{slug}/certificates/{visible['id']}/file-url")
    assert file_url.status_code == 200
    download = fresh_client.get(file_url.json()["url"])
    assert download.status_code == 200
    assert download.content.startswith(b"%PDF-")

    hidden_file = fresh_client.get(f"/api/portfolio/public/{slug}/certificates/{hidden['id']}/file-url")
    assert hidden_file.status_code == 404
    assert hidden_file.json()["detail"]["code"] == "document_not_public"

    unknown_file = fresh_client.get(f"/api/portfolio/public/{slug}/certificates/{uuid.uuid4()}/file-url")
    assert unknown_file.status_code == 404

    missing_slug = fresh_client.get("/api/portfolio/public/no-such-portfolio")
    assert missing_slug.status_code == 404
    assert missing_slug.json()["detail"]["code"] == "portfolio_not_found"

    # Hiding the whole portfolio makes both metadata and documents unreachable.
    private = client.put(
        "/api/portfolio", json=_portfolio_payload(slug, [visible["id"], hidden["id"]], is_public=False)
    )
    assert private.status_code == 200
    assert fresh_client.get(f"/api/portfolio/public/{slug}").status_code == 404
    assert (
        fresh_client.get(f"/api/portfolio/public/{slug}/certificates/{visible['id']}/file-url").status_code == 404
    )


def test_portfolio_validation_ownership_and_slug_conflicts(client, fresh_client):
    register(client, "First Owner")
    cert = upload_and_confirm(client, "Owned Certificate", skills=["Python"])
    slug = f"first-{uuid.uuid4().hex[:8]}"
    assert client.put("/api/portfolio", json=_portfolio_payload(slug, [cert["id"]])).status_code == 200

    register(fresh_client, "Second Owner")
    other_cert_response = upload_pdf(fresh_client, title="Other Certificate")
    assert other_cert_response.status_code == 201
    other_cert = other_cert_response.json()

    taken = fresh_client.put("/api/portfolio", json=_portfolio_payload(slug, []))
    assert taken.status_code == 409
    assert taken.json()["detail"]["code"] == "slug_taken"

    cross_user_cert = fresh_client.put(
        "/api/portfolio", json=_portfolio_payload("second-owner-portfolio", [other_cert["id"], cert["id"]])
    )
    assert cross_user_cert.status_code == 400
    assert cross_user_cert.json()["detail"]["code"] == "invalid_certificates"

    bad_slug = fresh_client.put("/api/portfolio", json=_portfolio_payload("Bad Slug!", []))
    assert bad_slug.status_code == 422

    # Keeping your own slug is not a conflict.
    own = fresh_client.put("/api/portfolio", json=_portfolio_payload("second-owner-portfolio", [other_cert["id"]]))
    assert own.status_code == 200

    # Deleting a certificate cascades out of the portfolio selection.
    assert client.delete(f"/api/certificates/{cert['id']}").status_code == 204
    after = client.get("/api/portfolio").json()
    assert after["certificates"] == []


def test_resume_requires_confirmed_owned_certificates(client, fresh_client):
    register(client, "Resume Student")
    unconfirmed = upload_pdf(client, title="Draft Workshop", category="Workshop").json()
    blocked = client.post("/api/resume/generate", json={"certificate_ids": [unconfirmed["id"]]})
    assert blocked.status_code == 400
    detail = blocked.json()["detail"]
    assert detail["code"] == "unconfirmed_certificates"
    assert detail["unconfirmed_titles"] == ["Draft Workshop"]

    empty = client.post("/api/resume/generate", json={"certificate_ids": []})
    assert empty.status_code == 422

    register(fresh_client, "Other Student")
    other = upload_and_confirm(fresh_client, "Someone Else's Certificate", skills=["Go"])
    stolen = client.post("/api/resume/generate", json={"certificate_ids": [other["id"]]})
    assert stolen.status_code == 400
    assert stolen.json()["detail"]["code"] == "no_certificates"

    nonexistent_role = client.post(
        "/api/resume/generate", json={"certificate_ids": [other["id"]], "role_slug": "astronaut"}
    )
    assert nonexistent_role.status_code == 400


def test_resume_generation_and_pdf_export(client):
    register(client, "Resume Student")
    first = upload_and_confirm(
        client,
        "Data Analytics Workshop",
        skills=["Python", "SQL", "Data Analysis"],
        category="Workshop",
        organization="Analytics Academy",
        issue_date="2026-02-10",
    )
    second = upload_and_confirm(
        client,
        "Backend Development Internship",
        skills=["Python", "FastAPI", "SQL"],
        category="Internship",
        organization="TechNova (demo)",
        issue_date="2026-06-30",
    )

    generated = client.post(
        "/api/resume/generate",
        json={"certificate_ids": [first["id"], second["id"]], "role_slug": "data-analyst"},
    )
    assert generated.status_code == 200, generated.text
    resume = generated.json()
    assert resume["full_name"] == "Resume Student"
    assert resume["email"]
    assert resume["generated_by"] == "template"
    assert resume["role_name"] == "Data Analyst"
    assert [item["certificate_id"] for item in resume["achievements"]] == [first["id"], second["id"]]
    workshop_bullet = resume["achievements"][0]["bullet"]
    internship_bullet = resume["achievements"][1]["bullet"]
    assert "Data Analytics Workshop" in workshop_bullet and "Analytics Academy" in workshop_bullet
    assert "Attended" in workshop_bullet
    assert "Backend Development Internship" in internship_bullet and "TechNova (demo)" in internship_bullet
    assert "Completed" in internship_bullet
    assert resume["skills"] == ["Data Analysis", "FastAPI", "Python", "SQL"]
    assert resume["summary"]

    export_payload = {
        "certificate_ids": [first["id"], second["id"]],
        "role_slug": "data-analyst",
        "resume": {
            "generated_by": "template",
            "summary": resume["summary"],
            "achievements": [
                {**item, "bullet": f"Custom grounded bullet about {item['title']}."}
                for item in resume["achievements"]
            ],
            "skills": resume["skills"],
        },
    }
    exported = client.post("/api/resume/export", json=export_payload)
    assert exported.status_code == 200, exported.text
    assert exported.headers["content-type"].startswith("application/pdf")
    assert "attachment" in exported.headers["content-disposition"]
    assert exported.content.startswith(b"%PDF-")
    reader = PdfReader(io.BytesIO(exported.content))
    text = "\n".join(page.extract_text() or "" for page in reader.pages)
    assert "Resume Student" in text
    assert "Custom grounded bullet about Data Analytics Workshop." in text
    assert "Proofolio does not independently authenticate certificates" in text

    direct = client.post("/api/resume/export", json={"certificate_ids": [first["id"]]})
    assert direct.status_code == 200
    assert direct.content.startswith(b"%PDF-")

    mismatched = client.post(
        "/api/resume/export",
        json={
            "certificate_ids": [first["id"]],
            "resume": {
                "generated_by": "template",
                "summary": "Summary",
                "achievements": [
                    {
                        "certificate_id": str(uuid.uuid4()),
                        "title": "Fake",
                        "organization": "",
                        "issue_date": None,
                        "bullet": "This bullet references a certificate that was not selected.",
                    }
                ],
                "skills": [],
            },
        },
    )
    assert mismatched.status_code == 400
    assert mismatched.json()["detail"]["code"] == "invalid_resume"


def test_demo_workspace_and_health(client, fresh_client):
    health = fresh_client.get("/api/health")
    assert health.status_code == 200
    info = health.json()
    assert info["status"] == "ok"
    assert info["database"]["connected"] is True
    assert info["storage"] == {"backend": "local", "ready": True}
    assert info["ai"]["gemini_configured"] is False
    assert info["demo_mode"] is True

    login = fresh_client.post("/api/auth/demo-login")
    assert login.status_code == 200, login.text
    demo_user = login.json()
    assert demo_user["email"] == "demo@proofolio.app"
    assert demo_user["is_demo"] is True

    dashboard = fresh_client.get("/api/dashboard").json()
    stats = dashboard["stats"]
    assert stats["total_certificates"] == 7
    assert stats["workshops"] == 1
    assert stats["internships"] == 1
    assert stats["skills_count"] == 29
    assert stats["categories_count"] == 6
    assert stats["confirmed_count"] == 7
    assert stats["public_certificates"] == 2
    assert len(dashboard["recent_certificates"]) == 5
    assert dashboard["career_preview"]["role_slug"] == "full-stack-developer"
    assert dashboard["career_preview"]["evidenced_count"] == 8
    assert dashboard["career_preview"]["required_count"] == 9
    assert dashboard["career_preview"]["coverage"] == 88.9
    assert dashboard["portfolio"] == {"slug": "aisha-rahman-demo", "is_public": True, "selected_count": 7}

    public = fresh_client.get("/api/portfolio/public/aisha-rahman-demo")
    assert public.status_code == 200
    portfolio = public.json()
    assert portfolio["full_name"] == "Aisha Rahman"
    assert len(portfolio["certificates"]) == 2
    assert {cert["category"] for cert in portfolio["certificates"]} == {"Competition", "Hackathon"}

    for cert in portfolio["certificates"]:
        link = fresh_client.get(f"/api/portfolio/public/aisha-rahman-demo/certificates/{cert['id']}/file-url")
        assert link.status_code == 200, link.text
        pdf = fresh_client.get(link.json()["url"])
        assert pdf.status_code == 200
        text = "\n".join(page.extract_text() or "" for page in PdfReader(io.BytesIO(pdf.content)).pages)
        assert "SAMPLE RECORD" in text.upper()

    # A certificate outside the public selection is not downloadable publicly.
    demo_certs = fresh_client.get("/api/certificates").json()["items"]
    private_cert = next(cert for cert in demo_certs if not cert["is_public"])
    denied = fresh_client.get(
        f"/api/portfolio/public/aisha-rahman-demo/certificates/{private_cert['id']}/file-url"
    )
    assert denied.status_code == 404

    # Signing in with the documented demo password works and demo-login is repeatable.
    assert fresh_client.post("/api/auth/logout").status_code == 204
    assert (
        fresh_client.post(
            "/api/auth/login", json={"email": "demo@proofolio.app", "password": "Demo1234!"}
        ).status_code
        == 200
    )
    assert fresh_client.post("/api/auth/demo-login").status_code == 200
    assert fresh_client.get("/api/dashboard").json()["stats"]["total_certificates"] == 7
