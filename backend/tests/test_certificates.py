from helpers import make_pdf, register, upload_bytes, upload_pdf


def test_upload_preview_and_signed_url(client, fresh_client):
    register(client)
    response = upload_pdf(client, title="Python Basics Certificate", organization="Example Academy")
    assert response.status_code == 201, response.text
    cert = response.json()
    assert cert["extraction_status"] == "pending"
    assert cert["verification_status"] == "unverified"
    assert cert["data_source"] == "manual"
    assert cert["is_public"] is False
    assert cert["skills"] == []

    signed = client.get(f"/api/certificates/{cert['id']}/file-url")
    assert signed.status_code == 200
    body = signed.json()
    assert body["url"].startswith(f"/api/files/{cert['id']}?token=")
    assert body["expires_in"] == 300

    # Signed links are temporary and work without a session cookie.
    anonymous = fresh_client.get(body["url"])
    assert anonymous.status_code == 200
    assert anonymous.headers["content-type"].startswith("application/pdf")
    assert anonymous.content.startswith(b"%PDF-")
    assert "no-store" in anonymous.headers["cache-control"]

    tampered = fresh_client.get(body["url"][:-2] + "xx")
    assert tampered.status_code == 403
    assert tampered.json()["detail"]["code"] == "invalid_link"
    assert fresh_client.get(f"/api/files/{cert['id']}").status_code == 422


def test_duplicate_upload_is_blocked(client):
    register(client)
    pdf = make_pdf(["Certificate of Completion", "Unique duplicate check"])
    first = upload_bytes(client, pdf, filename="first.pdf", title="First copy")
    assert first.status_code == 201
    second = upload_bytes(client, pdf, filename="second.pdf", title="Second copy")
    assert second.status_code == 409
    detail = second.json()["detail"]
    assert detail["code"] == "duplicate_file"
    assert detail["existing_certificate_id"] == first.json()["id"]

    listing = client.get("/api/certificates")
    assert listing.json()["total"] == 1


def test_upload_validation_errors(client, monkeypatch):
    register(client)
    unsupported = upload_bytes(client, b"%PDF-1.4 data", filename="notes.exe", mime="application/octet-stream")
    assert unsupported.status_code == 400
    assert unsupported.json()["detail"]["code"] == "unsupported_file_type"

    fake = upload_bytes(client, b"this is not a pdf", filename="fake.pdf")
    assert fake.status_code == 400
    assert fake.json()["detail"]["code"] == "invalid_file_content"

    fake_png = upload_bytes(client, b"\x89PNG\r\n\x1a\n" + b"0" * 20, filename="image.png", mime="image/png")
    assert fake_png.status_code == 201

    fake_jpg = upload_bytes(client, b"GIF89a not jpeg", filename="photo.jpg", mime="image/jpeg")
    assert fake_jpg.status_code == 400

    empty = upload_bytes(client, b"", filename="empty.pdf")
    assert empty.status_code == 400
    assert empty.json()["detail"]["code"] == "empty_file"

    bad_category = upload_pdf(client, category="NotACategory")
    assert bad_category.status_code == 400
    assert bad_category.json()["detail"]["code"] == "invalid_category"

    bad_date = upload_pdf(client, issue_date="14-03-2026")
    assert bad_date.status_code == 400
    assert bad_date.json()["detail"]["code"] == "invalid_issue_date"

    from app.config import settings

    monkeypatch.setattr(settings, "max_upload_mb", 0)
    too_large = upload_pdf(client, title="Too big")
    assert too_large.status_code == 413
    assert too_large.json()["detail"]["code"] == "file_too_large"


def test_certificates_are_owner_only(client, fresh_client):
    register(client, "Owner Student")
    created = upload_pdf(client, title="Owner's Certificate")
    assert created.status_code == 201
    cert_id = created.json()["id"]
    pdf = make_pdf(["Owner only document", "Reference owner-check"])

    register(fresh_client, "Other Student")
    assert fresh_client.get(f"/api/certificates/{cert_id}").status_code == 404
    assert fresh_client.put(f"/api/certificates/{cert_id}", json={"title": "Hijacked"}).status_code == 404
    assert fresh_client.delete(f"/api/certificates/{cert_id}").status_code == 404
    assert fresh_client.post(f"/api/certificates/{cert_id}/process").status_code == 404
    assert fresh_client.get(f"/api/certificates/{cert_id}/file-url").status_code == 404
    assert fresh_client.patch(f"/api/certificates/{cert_id}/visibility", json={"is_public": True}).status_code == 404
    assert fresh_client.get("/api/certificates").json()["total"] == 0

    # Duplicate detection is per-user: another student can upload the same file.
    own_copy = upload_bytes(client, pdf, filename="owner.pdf", title="Owner PDF")
    assert own_copy.status_code == 201
    other_copy = upload_bytes(fresh_client, pdf, filename="other.pdf", title="Other copy")
    assert other_copy.status_code == 201


def test_update_confirm_visibility_and_skills(client):
    register(client)
    created = upload_pdf(client).json()
    cert_id = created["id"]

    visibility = client.patch(f"/api/certificates/{cert_id}/visibility", json={"is_public": True})
    assert visibility.status_code == 200
    assert visibility.json()["is_public"] is True
    assert visibility.json()["verification_status"] == "unverified"

    put_visibility_only = client.put(f"/api/certificates/{cert_id}", json={"is_public": False})
    assert put_visibility_only.status_code == 200
    assert put_visibility_only.json()["verification_status"] == "unverified"
    assert put_visibility_only.json()["student_confirmed_at"] is None

    updated = client.put(
        f"/api/certificates/{cert_id}",
        json={
            "title": "  React  Workshop  ",
            "organization": "Example Academy",
            "issue_date": "2026-03-14",
            "category": "Workshop",
            "description": "Hands-on workshop.",
            "skills": ["react.js", "Node", "React", "node", "x"],
            "confirm": True,
        },
    )
    assert updated.status_code == 200, updated.text
    body = updated.json()
    assert body["title"] == "React Workshop"
    assert body["category"] == "Workshop"
    assert body["issue_date"] == "2026-03-14"
    assert body["verification_status"] == "student_confirmed"
    assert body["data_source"] == "manual"
    assert body["student_confirmed_at"] is not None
    names = [skill["name"] for skill in body["skills"]]
    assert names == ["Node.js", "React"]
    assert all(skill["source"] == "student" for skill in body["skills"])

    added = client.post(f"/api/certificates/{cert_id}/skills", json={"name": "Docker"})
    assert added.status_code == 201
    assert [skill["name"] for skill in added.json()["skills"]] == ["Docker", "Node.js", "React"]
    docker = next(skill for skill in added.json()["skills"] if skill["name"] == "Docker")

    removed = client.delete(f"/api/certificates/{cert_id}/skills/{docker['id']}")
    assert removed.status_code == 200
    assert [skill["name"] for skill in removed.json()["skills"]] == ["Node.js", "React"]

    missing = client.delete(f"/api/certificates/{cert_id}/skills/{docker['id']}")
    assert missing.status_code == 404
    assert missing.json()["detail"]["code"] == "skill_link_not_found"

    bad = client.put(f"/api/certificates/{cert_id}", json={"title": "   "})
    assert bad.status_code == 400
    assert bad.json()["detail"]["code"] == "invalid_title"


def test_process_fallback_extraction_and_confirm(client):
    register(client, "Test Student")
    response = upload_pdf(
        client,
        title="Meta Front-End Certificate",
        filename="meta-frontend-certificate.pdf",
        extra_lines=[
            "Issued by Coursera",
            "March 14, 2026",
            "Skills: React, TypeScript, Node.js and HTML and CSS",
        ],
        category="Other",
    )
    assert response.status_code == 201, response.text
    cert_id = response.json()["id"]

    processed = client.post(f"/api/certificates/{cert_id}/process")
    assert processed.status_code == 200, processed.text
    result = processed.json()
    assert result["ai_status"] == "manual_fallback"
    assert result["extraction_status"] == "manual_required"
    assert result["manual_required"] is True
    assert result["model_used"] == ""
    assert "Gemini is not configured" in result["error_message"]
    assert "Coursera" in result["raw_text"]
    extracted = result["extracted"]
    assert extracted["student_name"] == "Test Student"
    assert extracted["title"].lower() == "meta frontend certificate"
    assert extracted["organization"] == "Coursera"
    assert extracted["issue_date"] == "2026-03-14"
    assert extracted["category"] == "Online Course"
    assert {"React", "TypeScript", "Node.js", "HTML/CSS"}.issubset(set(extracted["skills"]))

    detail = client.get(f"/api/certificates/{cert_id}").json()
    assert detail["extraction_status"] == "manual_required"
    assert detail["extracted"]["ai_status"] == "manual_fallback"
    assert detail["extracted"]["extracted_json"]["organization"] == "Coursera"

    confirmed = client.put(
        f"/api/certificates/{cert_id}",
        json={
            "title": "Meta Front-End Developer Certificate",
            "organization": "Coursera",
            "issue_date": "2026-03-14",
            "category": "Certification",
            "description": "Reviewed by the student.",
            "skills": extracted["skills"],
            "confirm": True,
        },
    )
    assert confirmed.status_code == 200
    body = confirmed.json()
    assert body["verification_status"] == "student_confirmed"
    # AI did not complete extraction, so the confirmed source stays manual.
    assert body["data_source"] == "manual"


def test_delete_certificate_removes_record_and_file(client, fresh_client):
    register(client)
    created = upload_pdf(client, title="To be deleted").json()
    cert_id = created["id"]
    url = client.get(f"/api/certificates/{cert_id}/file-url").json()["url"]
    assert fresh_client.get(url).status_code == 200

    deleted = client.delete(f"/api/certificates/{cert_id}")
    assert deleted.status_code == 204
    assert client.get(f"/api/certificates/{cert_id}").status_code == 404
    assert fresh_client.get(url).status_code == 404
    assert client.get("/api/certificates").json()["total"] == 0


def test_list_search_filter_and_sort(client):
    register(client)
    upload_pdf(client, title="Alpha Python Workshop", category="Workshop", issue_date="2024-05-10")
    upload_pdf(client, title="Beta Hackathon", category="Hackathon", issue_date="2025-08-01")
    upload_pdf(client, title="Gamma Internship", category="Internship", issue_date="2026-01-15")

    all_items = client.get("/api/certificates").json()
    assert all_items["total"] == 3
    titles = [item["title"] for item in all_items["items"]]
    assert titles == ["Gamma Internship", "Beta Hackathon", "Alpha Python Workshop"]

    oldest = [item["title"] for item in client.get("/api/certificates?sort=oldest").json()["items"]]
    assert oldest == ["Alpha Python Workshop", "Beta Hackathon", "Gamma Internship"]

    by_title = [item["title"] for item in client.get("/api/certificates?sort=title").json()["items"]]
    assert by_title == ["Alpha Python Workshop", "Beta Hackathon", "Gamma Internship"]

    assert client.get("/api/certificates?category=Hackathon").json()["total"] == 1
    assert client.get("/api/certificates?year=2026").json()["total"] == 1
    assert client.get("/api/certificates?q=gamma").json()["total"] == 1
    assert client.get("/api/certificates?q=python").json()["total"] == 1
    assert client.get("/api/certificates?q=does-not-exist").json()["total"] == 0
