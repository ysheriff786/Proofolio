import io
import uuid

from pypdf import PdfReader

from helpers import register, upload_and_confirm

PRIVATE_EMAIL_MARKER = "private-student@example.com"


def _payload(slug: str, cert_ids: list[str], **overrides):
    payload = {
        "slug": slug,
        "headline": "Aspiring developer",
        "bio": "I build small web apps.",
        "is_public": True,
        "certificate_ids": cert_ids,
    }
    payload.update(overrides)
    return payload


def _setup_public_student(client) -> tuple[str, dict, dict]:
    user, _ = register(client, "Privacy Student")
    profile = client.put(
        "/api/profile",
        json={
            "headline": "Profile headline",
            "bio": "Profile bio",
            "university": "Example University",
            "degree": "B.Sc. Computer Science",
            "graduation_year": 2027,
            "location": "Lagos, Nigeria",
            "phone": "+2340000000000",
            "career_interests": "Backend engineering, developer tooling",
            "github_url": "https://github.com/example-student",
            "linkedin_url": "https://www.linkedin.com/in/example-student",
        },
    )
    assert profile.status_code == 200, profile.text
    cert = upload_and_confirm(client, "Visibility Certificate", skills=["Python", "SQL"])
    client.patch(f"/api/certificates/{cert['id']}/visibility", json={"is_public": True})
    slug = f"privacy-{uuid.uuid4().hex[:8]}"
    saved = client.put("/api/portfolio", json=_payload(slug, [cert["id"]]))
    assert saved.status_code == 200, saved.text
    return slug, cert, saved.json()


def test_portfolio_visibility_defaults_and_public_sections(client, fresh_client):
    slug, cert, saved = _setup_public_student(client)
    for flag in [
        "show_about",
        "show_education",
        "show_skills",
        "show_certificates",
        "show_github",
        "show_linkedin",
        "show_timeline",
        "show_location",
    ]:
        assert saved[flag] is True, flag

    body = fresh_client.get(f"/api/portfolio/public/{slug}").json()
    assert body["full_name"] == "Privacy Student"
    assert body["bio"] == "I build small web apps."
    assert body["location"] == "Lagos, Nigeria"
    assert body["university"] == "Example University"
    assert body["degree"] == "B.Sc. Computer Science"
    assert body["graduation_year"] == 2027
    assert body["career_interests"] == "Backend engineering, developer tooling"
    assert body["github_url"] == "https://github.com/example-student"
    assert body["linkedin_url"] == "https://www.linkedin.com/in/example-student"
    assert [s["name"] for s in body["skills"]] == ["Python", "SQL"]
    assert [c["id"] for c in body["certificates"]] == [cert["id"]]
    assert [t["title"] for t in body["timeline"]] == ["Visibility Certificate"]
    assert body["has_resume"] is True
    # Contact details and private fields are never part of the public payload.
    for key in ("email", "phone", "password", "target_role_slug"):
        assert key not in body
    assert PRIVATE_EMAIL_MARKER not in str(body)

    # Public resume: confirmed public certificates only, never email or phone.
    resume = fresh_client.get(f"/api/portfolio/public/{slug}/resume")
    assert resume.status_code == 200
    assert resume.headers["content-type"].startswith("application/pdf")
    text = "\n".join(page.extract_text() or "" for page in PdfReader(io.BytesIO(resume.content)).pages)
    assert "Privacy Student" in text
    assert "Visibility Certificate" in text
    assert "example.com" not in text
    assert "+2340000000000" not in text


def test_portfolio_visibility_toggles_hide_sections(client, fresh_client):
    slug, cert, _ = _setup_public_student(client)

    hidden = client.put(
        "/api/portfolio",
        json=_payload(
            slug,
            [cert["id"]],
            show_about=False,
            show_education=False,
            show_skills=False,
            show_certificates=False,
            show_github=False,
            show_linkedin=False,
            show_timeline=False,
            show_location=False,
        ),
    )
    assert hidden.status_code == 200, hidden.text
    body = fresh_client.get(f"/api/portfolio/public/{slug}").json()
    assert body["bio"] == ""
    assert body["career_interests"] == ""
    assert body["location"] == ""
    assert body["university"] == "" and body["degree"] == "" and body["graduation_year"] is None
    assert body["github_url"] == "" and body["linkedin_url"] == ""
    assert body["skills"] == []
    assert body["certificates"] == []
    assert body["timeline"] == []
    assert body["has_resume"] is False

    blocked_file = fresh_client.get(
        f"/api/portfolio/public/{slug}/certificates/{cert['id']}/file-url"
    )
    assert blocked_file.status_code == 404
    assert fresh_client.get(f"/api/portfolio/public/{slug}/resume").status_code == 404

    # Re-enabling restores the sections, proving the flags are persisted.
    shown = client.put("/api/portfolio", json=_payload(slug, [cert["id"]]))
    assert shown.status_code == 200
    restored = fresh_client.get(f"/api/portfolio/public/{slug}").json()
    assert restored["location"] == "Lagos, Nigeria"
    assert [c["id"] for c in restored["certificates"]] == [cert["id"]]
    assert fresh_client.get(f"/api/portfolio/public/{slug}/resume").status_code == 200


def test_private_certificates_never_exposed(client, fresh_client):
    register(client, "Private Docs Student")
    public_cert = upload_and_confirm(client, "Public Cert", skills=["Python"])
    private_cert = upload_and_confirm(client, "Private Cert", skills=["Secrets"])
    client.patch(f"/api/certificates/{public_cert['id']}/visibility", json={"is_public": True})
    slug = f"private-docs-{uuid.uuid4().hex[:8]}"
    saved = client.put(
        "/api/portfolio",
        json=_payload(slug, [public_cert["id"], private_cert["id"]]),
    )
    assert saved.status_code == 200

    body = fresh_client.get(f"/api/portfolio/public/{slug}").json()
    assert [c["id"] for c in body["certificates"]] == [public_cert["id"]]
    assert {s["name"] for s in body["skills"]} == {"Python"}
    denied = fresh_client.get(
        f"/api/portfolio/public/{slug}/certificates/{private_cert['id']}/file-url"
    )
    assert denied.status_code == 404

    # Hide the certificates section: public resume unavailable even though a cert is public.
    saved = client.put("/api/portfolio", json=_payload(slug, [public_cert["id"]], show_certificates=False))
    assert saved.status_code == 200
    assert fresh_client.get(f"/api/portfolio/public/{slug}/resume").status_code == 404


def test_profile_social_url_validation_and_career_interests(client):
    register(client, "Social Validation Student")
    saved = client.put(
        "/api/profile",
        json={
            "linkedin_url": "https://linkedin.com/in/valid-user",
            "github_url": "https://github.com/valid-user",
            "career_interests": "  Cloud   engineering  ",
        },
    )
    assert saved.status_code == 200, saved.text
    assert saved.json()["linkedin_url"] == "https://linkedin.com/in/valid-user"
    assert saved.json()["github_url"] == "https://github.com/valid-user"
    assert saved.json()["career_interests"] == "Cloud engineering"

    for payload in [
        {"github_url": "https://evil.example/github"},
        {"github_url": "https://github.com.evil.example/user"},
        {"github_url": "https://user:pass@github.com/user"},
        {"linkedin_url": "https://github.com/user"},
        {"linkedin_url": "javascript:alert(1)"},
        {"github_url": "ftp://github.com/user"},
    ]:
        response = client.put("/api/profile", json=payload)
        assert response.status_code == 422, payload

    cleared = client.put("/api/profile", json={"linkedin_url": "", "github_url": ""})
    assert cleared.status_code == 200
    assert cleared.json()["linkedin_url"] == "" and cleared.json()["github_url"] == ""


def test_portfolio_preview_available_before_publishing(client, fresh_client):
    slug, cert, _ = _setup_public_student(client)
    hidden = client.put("/api/portfolio", json=_payload(slug, [cert["id"]], is_public=False))
    assert hidden.status_code == 200
    assert fresh_client.get(f"/api/portfolio/public/{slug}").status_code == 404

    preview = client.get("/api/portfolio/preview")
    assert preview.status_code == 200, preview.text
    body = preview.json()
    assert body["slug"] == slug
    assert body["bio"] == "I build small web apps."
    assert [c["id"] for c in body["certificates"]] == [cert["id"]]
    assert "email" not in body and "phone" not in body
    # Preview is owner-only.
    assert fresh_client.get("/api/portfolio/preview").status_code == 401


def test_legacy_unsafe_social_urls_are_not_exposed_publicly(client, fresh_client):
    register(client, "Legacy URL Student")
    slug = f"legacy-url-{uuid.uuid4().hex[:8]}"
    saved = client.put(
        "/api/portfolio",
        json=_payload(slug, []),
    )
    assert saved.status_code == 200
    # Simulate a pre-validation row directly in the database.
    from app.database import SessionLocal
    from app.models import User
    from sqlalchemy import select

    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.full_name == "Legacy URL Student"))
        user.profile.github_url = "https://github.com.evil.example/fake"
        user.profile.linkedin_url = "javascript:alert(1)"
        db.commit()

    body = fresh_client.get(f"/api/portfolio/public/{slug}").json()
    assert body["github_url"] == ""
    assert body["linkedin_url"] == ""
