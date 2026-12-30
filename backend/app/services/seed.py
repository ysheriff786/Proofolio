"""Idempotent taxonomy, career framework and isolated demo-workspace seeding."""
from __future__ import annotations

import hashlib
import io
import logging
import uuid
from datetime import date, datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..models import (
    CareerRole,
    Certificate,
    CertificateSkill,
    ExtractedCertificateData,
    Portfolio,
    PortfolioCertificate,
    RoleSkill,
    Skill,
    StudentProfile,
    User,
)
from ..security import hash_password
from ..seed_data import ROLE_FRAMEWORK, SKILL_CATEGORY, SKILL_TAXONOMY
from .storage import StorageError, get_storage

logger = logging.getLogger(__name__)

DEMO_EMAIL = "demo@proofolio.app"
DEMO_PASSWORD = "Demo1234!"


def seed_taxonomy(db: Session) -> None:
    existing_skills = {s.name: s for s in db.scalars(select(Skill)).all()}
    for category, names in SKILL_TAXONOMY.items():
        for name in names:
            skill = existing_skills.get(name)
            if not skill:
                skill = Skill(name=name, category=category)
                db.add(skill)
                existing_skills[name] = skill
    db.flush()

    for role_data in ROLE_FRAMEWORK:
        role = db.scalar(select(CareerRole).where(CareerRole.slug == role_data["slug"]))
        if not role:
            role = CareerRole(slug=role_data["slug"], name=role_data["name"])
            db.add(role)
            db.flush()
        role.name = role_data["name"]
        role.description = role_data["description"]
        role.icon = role_data["icon"]

        wanted_ids = {existing_skills[name].id for name in role_data["skills"]}
        current = {link.skill_id: link for link in role.role_skills}
        for skill_id, link in list(current.items()):
            if skill_id not in wanted_ids:
                db.delete(link)
        for index, name in enumerate(role_data["skills"]):
            skill = existing_skills[name]
            link = current.get(skill.id)
            if not link:
                link = RoleSkill(role_id=role.id, skill_id=skill.id)
                db.add(link)
            link.required = True
            link.sort_order = index
    db.commit()


def _demo_pdf(title: str, organization: str, issued: date, student: str, category: str) -> bytes:
    from reportlab.lib.colors import HexColor
    from reportlab.lib.pagesizes import A4, landscape
    from reportlab.pdfgen import canvas

    buffer = io.BytesIO()
    width, height = landscape(A4)
    c = canvas.Canvas(buffer, pagesize=(width, height))
    c.setFillColor(HexColor("#F7F5FF"))
    c.rect(0, 0, width, height, fill=1, stroke=0)
    c.setStrokeColor(HexColor("#4F46E5"))
    c.setLineWidth(3)
    c.rect(28, 28, width - 56, height - 56, fill=0, stroke=1)
    c.setFont("Helvetica-Bold", 11)
    c.setFillColor(HexColor("#DC2626"))
    c.drawCentredString(width / 2, height - 70, "SAMPLE RECORD — PROOFOLIO DEMO WORKSPACE — NOT A REAL CREDENTIAL")
    c.setFillColor(HexColor("#0F172A"))
    c.setFont("Helvetica-Bold", 30)
    c.drawCentredString(width / 2, height - 150, "Certificate")
    c.setFont("Helvetica", 14)
    c.setFillColor(HexColor("#64748B"))
    c.drawCentredString(width / 2, height - 180, category)
    c.setFillColor(HexColor("#312E81"))
    c.setFont("Helvetica-Bold", 20)
    c.drawCentredString(width / 2, height - 250, title[:70])
    c.setFillColor(HexColor("#475569"))
    c.setFont("Helvetica", 12)
    c.drawCentredString(width / 2, height - 286, f"Issued by {organization}")
    c.setFillColor(HexColor("#0F172A"))
    c.setFont("Helvetica-Oblique", 14)
    c.drawCentredString(width / 2, height - 345, f"Presented to {student}")
    c.setFont("Helvetica", 11)
    c.setFillColor(HexColor("#64748B"))
    c.drawCentredString(width / 2, height - 372, issued.strftime("%d %B %Y"))
    c.setFont("Helvetica", 9)
    c.drawCentredString(
        width / 2,
        75,
        "This sample PDF exists only to demonstrate Proofolio file storage and preview. It is not an achievement.",
    )
    c.showPage()
    c.save()
    return buffer.getvalue()


DEMO_CERTIFICATES = [
    {
        "title": "Meta Front-End Developer Professional Certificate",
        "organization": "Coursera",
        "issue_date": date(2026, 2, 14),
        "category": "Online Course",
        "description": "Sample record: a front-end specialization covering semantic HTML, responsive interfaces and React fundamentals.",
        "skills": ["HTML/CSS", "JavaScript", "React", "Responsive Design", "UI/UX Design"],
        "file_name": "meta-frontend-certificate.pdf",
    },
    {
        "title": "Smart India Hackathon — Grand Finalist",
        "organization": "AICTE",
        "issue_date": date(2026, 8, 22),
        "category": "Hackathon",
        "description": "Sample record: finalist team built a civic-issue reporting web app with a React client and a typed Node.js API.",
        "skills": ["TypeScript", "React", "Node.js", "REST APIs", "Teamwork", "Problem Solving"],
        "file_name": "smart-india-hackathon.pdf",
    },
    {
        "title": "Full-Stack Web Development Internship",
        "organization": "TechNova Labs (demo)",
        "issue_date": date(2026, 6, 30),
        "category": "Internship",
        "description": "Sample record: eight-week internship building React features, Express services and SQL-backed dashboards.",
        "skills": ["JavaScript", "React", "Node.js", "Express.js", "SQL", "Git", "Docker"],
        "file_name": "fullstack-internship.pdf",
    },
    {
        "title": "Google Data Analytics Workshop",
        "organization": "Google Developer Student Clubs (demo)",
        "issue_date": date(2026, 3, 8),
        "category": "Workshop",
        "description": "Sample record: hands-on workshop on cleaning datasets, SQL queries and building clear visual reports.",
        "skills": ["Data Analysis", "SQL", "Excel", "Data Visualization", "Statistics", "Communication"],
        "file_name": "data-analytics-workshop.pdf",
    },
    {
        "title": "AWS Cloud Practitioner Essentials",
        "organization": "Amazon Web Services",
        "issue_date": date(2026, 9, 10),
        "category": "Online Course",
        "description": "Sample record: foundational cloud course covering AWS core services, shared responsibility and Linux basics.",
        "skills": ["AWS", "Cloud Computing", "Linux"],
        "file_name": "aws-cloud-essentials.pdf",
    },
    {
        "title": "National AI Innovation Challenge — Winner",
        "organization": "AI4India (demo)",
        "issue_date": date(2026, 10, 5),
        "category": "Competition",
        "description": "Sample record: winning team prototype used Python and scikit-learn to classify campus energy usage patterns.",
        "skills": ["Python", "Machine Learning", "Scikit-learn", "Pandas", "Data Analysis", "Technical Writing"],
        "file_name": "ai-innovation-challenge.pdf",
    },
    {
        "title": "Cyber Security Awareness Seminar",
        "organization": "CyberSafe Foundation (demo)",
        "issue_date": date(2026, 1, 20),
        "category": "Seminar",
        "description": "Sample record: seminar on phishing, password hygiene and basic organisational risk assessment.",
        "skills": ["Network Security", "Risk Assessment"],
        "file_name": "cybersecurity-seminar.pdf",
    },
]


def _seed_demo_workspace(db: Session) -> None:
    if not settings.seed_demo_data or not settings.demo_mode:
        return
    if db.scalar(select(User).where(User.email == DEMO_EMAIL)):
        return

    user = User(
        email=DEMO_EMAIL,
        password_hash=hash_password(DEMO_PASSWORD),
        full_name="Aisha Rahman",
        is_demo=True,
    )
    db.add(user)
    db.flush()

    full_stack = db.scalar(select(CareerRole).where(CareerRole.slug == "full-stack-developer"))
    profile = StudentProfile(
        user_id=user.id,
        headline="Full-Stack Developer in progress · turning certificates into evidence",
        bio=(
            "Demo student profile. I enjoy building student-focused web products and am currently strengthening "
            "my full-stack foundations through hands-on projects."
        ),
        university="Northfield Institute of Technology (demo)",
        degree="B.Tech in Computer Science",
        graduation_year=2027,
        location="Bengaluru, India",
        linkedin_url="https://www.linkedin.com/in/aisha-rahman-demo",
        github_url="https://github.com/aisha-rahman-demo",
        target_role_id=full_stack.id if full_stack else None,
    )
    db.add(profile)

    portfolio = Portfolio(
        user_id=user.id,
        slug="aisha-rahman-demo",
        headline="Certificates, skills and a clear path to full-stack engineering.",
        bio=(
            "I am building proof of my learning one certificate at a time. This demo portfolio shows selected "
            "achievements, the skills they evidence and the direction I am growing toward."
        ),
        is_public=True,
    )
    db.add(portfolio)
    db.flush()

    skill_map = {s.name: s for s in db.scalars(select(Skill)).all()}
    storage = None
    try:
        storage = get_storage()
    except StorageError:
        logger.warning("Storage unavailable while seeding demo workspace; metadata will still be seeded.")

    now = datetime.now(timezone.utc)
    for index, seed in enumerate(sorted(DEMO_CERTIFICATES, key=lambda c: c["issue_date"], reverse=True)):
        cert_id = uuid.uuid4()
        ext = "pdf"
        file_name = seed["file_name"]
        storage_key = f"{user.id}/{cert_id}.{ext}"
        pdf = _demo_pdf(seed["title"], seed["organization"], seed["issue_date"], user.full_name, seed["category"])
        if storage:
            try:
                storage.save(storage_key, pdf, "application/pdf")
            except Exception:  # noqa: BLE001 - demo seeding should not block startup
                logger.warning("Could not save demo PDF for %s", seed["title"])
        issued_dt = datetime.combine(seed["issue_date"], datetime.min.time(), tzinfo=timezone.utc)
        cert = Certificate(
            id=cert_id,
            user_id=user.id,
            title=seed["title"],
            organization=seed["organization"],
            issue_date=seed["issue_date"],
            category=seed["category"],
            description=seed["description"],
            file_name=file_name,
            storage_key=storage_key,
            mime_type="application/pdf",
            file_size=len(pdf),
            file_hash=hashlib.sha256(pdf).hexdigest(),
            extraction_status="completed",
            data_source="manual",
            verification_status="student_confirmed",
            student_confirmed_at=issued_dt + timedelta(days=2),
            is_public=index in (0, 2),
            created_at=issued_dt + timedelta(days=2),
            updated_at=issued_dt + timedelta(days=2),
        )
        db.add(cert)
        db.flush()
        for order, skill_name in enumerate(seed["skills"]):
            skill = skill_map[skill_name]
            db.add(CertificateSkill(certificate_id=cert.id, skill_id=skill.id, source="student"))
            db.flush()
        db.add(
            ExtractedCertificateData(
                certificate_id=cert.id,
                raw_text="Sample demo record. No OCR was performed and no AI model was called.",
                extracted_json={
                    "title": seed["title"],
                    "organization": seed["organization"],
                    "issue_date": seed["issue_date"].isoformat(),
                    "category": seed["category"],
                    "description": seed["description"],
                    "skills": seed["skills"],
                },
                ai_status="manual_fallback",
                model_used="demo-seed",
                error_message="Demo sample data — not produced by OCR or Gemini.",
            )
        )
        db.add(PortfolioCertificate(portfolio_id=portfolio.id, certificate_id=cert.id, sort_order=index))

    db.commit()


def initialize_data(db: Session) -> None:
    seed_taxonomy(db)
    _seed_demo_workspace(db)
