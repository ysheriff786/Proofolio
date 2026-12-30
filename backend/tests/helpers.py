import io
import uuid

from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas


def make_pdf(lines: list[str]) -> bytes:
    buffer = io.BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=A4)
    y = 790
    for line in lines:
        pdf.drawString(56, y, line)
        y -= 20
    pdf.showPage()
    pdf.save()
    return buffer.getvalue()


def register(client, name: str = "Test Student"):
    email = f"student-{uuid.uuid4().hex[:12]}@example.com"
    response = client.post(
        "/api/auth/register",
        json={"full_name": name, "email": email, "password": "StrongPass123!"},
    )
    assert response.status_code == 201, response.text
    return response.json(), email


def upload_bytes(client, data: bytes, filename: str = "certificate.pdf", mime: str = "application/pdf", **data_fields):
    form = {key: str(value) for key, value in data_fields.items()}
    files = {"file": (filename, data, mime)}
    return client.post("/api/certificates", files=files, data=form)


def upload_pdf(
    client,
    title: str = "React Workshop Certificate",
    extra_lines: list[str] | None = None,
    filename: str | None = None,
    **data,
):
    ref = uuid.uuid4().hex[:8]
    lines = [
        "Certificate of Completion",
        "Presented to Test Student",
        f"Reference {ref}",
    ] + list(extra_lines or [])
    pdf = make_pdf(lines)
    name = filename or f"{title.lower().replace(' ', '-')[:40]}-{ref}.pdf"
    response = upload_bytes(client, pdf, filename=name, title=title, **data)
    return response


def upload_and_confirm(client, title: str, skills: list[str], **data):
    response = upload_pdf(client, title=title, **data)
    assert response.status_code == 201, response.text
    cert = response.json()
    updated = client.put(
        f"/api/certificates/{cert['id']}",
        json={"skills": skills, "confirm": True},
    )
    assert updated.status_code == 200, updated.text
    return updated.json()
