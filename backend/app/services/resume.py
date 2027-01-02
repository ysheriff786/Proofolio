"""Grounded resume achievement generation and PDF export. AI never adds facts beyond selected certificates."""
from __future__ import annotations

import io
import json
import logging
import uuid
from datetime import date
from xml.sax.saxutils import escape

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..errors import api_error
from ..models import CareerRole, Certificate, User
from .ai import AIUnavailable, gemini_json

logger = logging.getLogger(__name__)


def _cert_skills(cert: Certificate) -> list[str]:
    return sorted({link.skill.name for link in cert.skill_links}, key=str.casefold)


def _clean(text: str, limit: int) -> str:
    return " ".join(str(text or "").split())[:limit]


def _date_label(value: date | None) -> str:
    return value.strftime("%b %Y") if value else ""


def _org_phrase(prefix: str, cert: Certificate) -> str:
    return f"{prefix} {cert.organization}" if cert.organization else ""


def _template_bullet(cert: Certificate) -> str:
    title = cert.title or "Certificate"
    org = cert.organization
    date_label = _date_label(cert.issue_date)
    skills = _cert_skills(cert)
    skill_text = ", ".join(skills[:4])
    when = f" ({date_label})" if date_label else ""
    category = cert.category

    if category == "Internship":
        at = _org_phrase("at", cert)
        tail = f", applying {skill_text}" if skill_text else ""
        text = f"Completed {title}{' ' + at if at else ''}{when}{tail}."
    elif category == "Hackathon":
        host = _org_phrase("hosted by", cert)
        tail = f", demonstrating {skill_text}" if skill_text else ""
        text = f"Participated in {title}{' ' + host if host else ''}{when}{tail}."
    elif category == "Competition":
        host = _org_phrase("organized by", cert)
        tail = f", demonstrating {skill_text}" if skill_text else ""
        text = f"Competed in {title}{' ' + host if host else ''}{when}{tail}."
    elif category in ("Workshop", "Seminar"):
        host = _org_phrase("led by", cert)
        tail = f", building exposure to {skill_text}" if skill_text else ""
        text = f"Attended {title}{' ' + host if host else ''}{when}{tail}."
    elif category in ("Online Course", "Certification"):
        source = _org_phrase("from", cert)
        tail = f", covering {skill_text}" if skill_text else ""
        text = f"Earned {title}{' ' + source if source else ''}{when}{tail}."
    else:
        parts = [part for part in [title, org, date_label] if part]
        lead = "Certificate: " + " — ".join(parts)
        tail = f", covering {skill_text}" if skill_text else ""
        text = f"{lead}{tail}."
    return _clean(text, 340)


def _template_summary(user: User, certs: list[Certificate], role: CareerRole | None, skills: list[str]) -> str:
    profile = user.profile
    sentences: list[str] = []
    if profile and profile.degree and profile.university:
        sentences.append(f"{user.full_name} is studying {profile.degree} at {profile.university}.")
    elif profile and profile.university:
        sentences.append(f"{user.full_name} is a student at {profile.university}.")
    elif profile and profile.degree:
        sentences.append(f"{user.full_name} is pursuing {profile.degree}.")
    else:
        sentences.append(f"{user.full_name} is building a documented record of learning achievements.")
    if role:
        sentences.append(f"Currently building toward a career as a {role.name}.")
    categories = sorted({c.category for c in certs if c.category})
    noun = "certificate" if len(certs) == 1 else "certificates"
    if categories:
        sentences.append(f"{len(certs)} selected {noun} span {', '.join(categories)}.")
    else:
        sentences.append(f"{len(certs)} selected {noun} are included in this resume.")
    if skills:
        sentences.append(f"Documented skills include {', '.join(skills[:8])}.")
    return _clean(" ".join(sentences), 620)


def _load_selected_certs(db: Session, user: User, certificate_ids: list[uuid.UUID]) -> list[Certificate]:
    certs = db.scalars(
        select(Certificate).where(Certificate.user_id == user.id, Certificate.id.in_(certificate_ids))
    ).all()
    by_id = {cert.id: cert for cert in certs}
    selected = [by_id[cid] for cid in certificate_ids if cid in by_id]
    if not selected:
        raise api_error(400, "no_certificates", "Select at least one certificate that belongs to your account.")
    unconfirmed = [c.title for c in selected if c.verification_status not in ("student_confirmed", "issuer_verified")]
    if unconfirmed:
        raise api_error(
            400,
            "unconfirmed_certificates",
            "Review and confirm every selected certificate before generating a resume.",
            unconfirmed_titles=unconfirmed,
        )
    return selected


def _template_achievements(certs: list[Certificate]) -> list[dict]:
    return [
        {
            "certificate_id": cert.id,
            "title": cert.title,
            "organization": cert.organization,
            "issue_date": cert.issue_date,
            "bullet": _template_bullet(cert),
        }
        for cert in certs
    ]


def _ai_resume_payload(certs: list[Certificate], role: CareerRole | None) -> dict:
    certificates = [
        {
            "certificate_id": str(cert.id),
            "title": cert.title,
            "organization": cert.organization,
            "issue_date": cert.issue_date.isoformat() if cert.issue_date else None,
            "category": cert.category,
            "description": cert.description,
            "skills": _cert_skills(cert),
        }
        for cert in certs
    ]
    role_name = role.name if role else "not specified"
    prompt = f"""You write grounded resume achievement bullets for a student.
Return ONLY JSON: {{"summary": string, "achievements": [{{"certificate_id": string, "bullet": string}}]}}.

Strict grounding rules:
- Use ONLY facts contained in the certificate data below. Never invent metrics, tools, responsibilities, outcomes, dates, employers, or qualifications.
- Write exactly one bullet for every certificate_id provided.
- Each bullet must be one sentence, at most 35 words, starting with an accurate past-tense action verb.
- A workshop, seminar or course is learning exposure: do not describe it as work experience or claim professional proficiency.
- Only mention skills that are listed on that certificate.
- The summary must be at most 70 words, factual, and may mention the target role only as an aspiration ("building toward...").
- Do not add skills, experience or education that is not present in the supplied data.

Target role (aspirational context only): {role_name}
Certificates:
{json.dumps(certificates, indent=2)}
"""
    return gemini_json(prompt)


def generate_resume_data(db: Session, user: User, certificate_ids: list[uuid.UUID], role_slug: str | None) -> dict:
    certs = _load_selected_certs(db, user, certificate_ids)
    role: CareerRole | None = None
    if role_slug:
        role = db.scalar(select(CareerRole).where(CareerRole.slug == role_slug))
        if not role:
            raise api_error(404, "role_not_found", "That career role is not in the framework.")

    skills_set: set[str] = set()
    for cert in certs:
        skills_set.update(_cert_skills(cert))
    skills = sorted(skills_set, key=str.casefold)

    template_bullets = {cert.id: _template_bullet(cert) for cert in certs}
    summary = _template_summary(user, certs, role, skills)
    bullets = dict(template_bullets)
    generated_by = "template"

    if settings.gemini_configured:
        try:
            ai = _ai_resume_payload(certs, role)
            ai_summary = _clean(ai.get("summary", ""), 650) if isinstance(ai.get("summary"), str) else ""
            if ai_summary:
                summary = ai_summary
            valid = 0
            raw_items = ai.get("achievements")
            if isinstance(raw_items, list):
                for item in raw_items:
                    if not isinstance(item, dict):
                        continue
                    try:
                        cert_id = uuid.UUID(str(item.get("certificate_id")))
                    except (ValueError, TypeError):
                        continue
                    bullet = _clean(item.get("bullet", ""), 360) if isinstance(item.get("bullet"), str) else ""
                    if cert_id in bullets and len(bullet) >= 20:
                        bullets[cert_id] = bullet
                        valid += 1
            if valid:
                generated_by = "gemini"
        except AIUnavailable:
            logger.info("Gemini resume generation unavailable; using grounded template.")
        except Exception:  # noqa: BLE001
            logger.exception("Unexpected resume AI error; using grounded template.")

    profile = user.profile
    achievements = [
        {
            "certificate_id": cert.id,
            "title": cert.title,
            "organization": cert.organization,
            "issue_date": cert.issue_date,
            "bullet": bullets[cert.id],
        }
        for cert in certs
    ]
    return {
        "full_name": user.full_name,
        "headline": (profile.headline if profile else "") or (f"Aspiring {role.name}" if role else ""),
        "email": user.email,
        "phone": profile.phone if profile else "",
        "location": profile.location if profile else "",
        "linkedin_url": profile.linkedin_url if profile else "",
        "github_url": profile.github_url if profile else "",
        "role_name": role.name if role else None,
        "role_slug": role.slug if role else None,
        "generated_by": generated_by,
        "summary": summary,
        "achievements": achievements,
        "skills": skills,
    }


def export_resume_pdf(db: Session, user: User, payload) -> bytes:
    certs = _load_selected_certs(db, user, payload.certificate_ids)
    if payload.resume is not None:
        cert_map = {cert.id: cert for cert in certs}
        provided: dict[uuid.UUID, str] = {}
        for item in payload.resume.achievements:
            bullet = _clean(item.bullet, 360)
            if item.certificate_id in cert_map and len(bullet) >= 10 and item.certificate_id not in provided:
                provided[item.certificate_id] = bullet
        if not provided:
            raise api_error(400, "invalid_resume", "The resume content did not match your selected certificates.")
        achievements = []
        for cert in certs:
            bullet = provided.get(cert.id) or _template_bullet(cert)
            achievements.append(
                {
                    "certificate_id": cert.id,
                    "title": cert.title,
                    "organization": cert.organization,
                    "issue_date": cert.issue_date,
                    "bullet": bullet,
                }
            )
        skills = sorted({skill for cert in certs for skill in _cert_skills(cert)}, key=str.casefold)
        role = db.scalar(select(CareerRole).where(CareerRole.slug == payload.role_slug)) if payload.role_slug else None
        summary = _clean(payload.resume.summary, 650) or _template_summary(user, certs, role, skills)
        header = {
            "full_name": user.full_name,
            "headline": (user.profile.headline if user.profile else "") or (f"Aspiring {role.name}" if role else ""),
            "email": user.email,
            "phone": user.profile.phone if user.profile else "",
            "location": user.profile.location if user.profile else "",
            "linkedin_url": user.profile.linkedin_url if user.profile else "",
            "github_url": user.profile.github_url if user.profile else "",
        }
    else:
        full = generate_resume_data(db, user, payload.certificate_ids, payload.role_slug)
        achievements = full["achievements"]
        skills = full["skills"]
        summary = full["summary"]
        header = full

    return _render_resume_pdf(header, summary, achievements, skills)


def export_public_resume_pdf(user: User, certs: list[Certificate]) -> bytes:
    """Public resume: confirmed public certificates only, never email or phone."""
    skills = sorted({skill for cert in certs for skill in _cert_skills(cert)}, key=str.casefold)
    profile = user.profile
    portfolio = user.portfolio
    summary = _template_summary(user, certs, None, skills)
    achievements = _template_achievements(certs)
    header = {
        "full_name": user.full_name,
        "headline": (portfolio.headline if portfolio else "") or (profile.headline if profile else ""),
        "email": "",
        "phone": "",
        "location": profile.location if profile and portfolio and portfolio.show_location else "",
        "linkedin_url": profile.linkedin_url if profile and portfolio and portfolio.show_linkedin else "",
        "github_url": profile.github_url if profile and portfolio and portfolio.show_github else "",
    }
    return _render_resume_pdf(header, summary, achievements, skills)


def _render_resume_pdf(header: dict, summary: str, achievements: list[dict], skills: list[str]) -> bytes:
    from reportlab.lib.colors import HexColor
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
    from reportlab.lib.units import mm
    from reportlab.platypus import HRFlowable, Paragraph, SimpleDocTemplate, Spacer

    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=18 * mm,
        rightMargin=18 * mm,
        topMargin=16 * mm,
        bottomMargin=16 * mm,
        title=f"{header['full_name']} — Resume",
        author=header["full_name"],
    )
    palette = {
        "navy": HexColor("#14213D"),
        "slate": HexColor("#475569"),
        "muted": HexColor("#64748B"),
        "teal": HexColor("#0F9D8A"),
        "line": HexColor("#CBD5E1"),
    }
    base = getSampleStyleSheet()
    name_style = ParagraphStyle("ResumeName", parent=base["Normal"], fontName="Helvetica-Bold", fontSize=22, leading=26, textColor=palette["navy"], spaceAfter=2)
    headline_style = ParagraphStyle("ResumeHeadline", parent=base["Normal"], fontName="Helvetica-Bold", fontSize=9.5, leading=13, textColor=palette["teal"], spaceAfter=4)
    contact_style = ParagraphStyle("ResumeContact", parent=base["Normal"], fontName="Helvetica", fontSize=8.5, leading=12, textColor=palette["slate"])
    section_style = ParagraphStyle("ResumeSection", parent=base["Normal"], fontName="Helvetica-Bold", fontSize=9, leading=12, textColor=palette["teal"], spaceBefore=10, spaceAfter=5)
    body_style = ParagraphStyle("ResumeBody", parent=base["Normal"], fontName="Helvetica", fontSize=9.5, leading=14, textColor=palette["navy"], spaceAfter=4)
    bullet_style = ParagraphStyle("ResumeBullet", parent=body_style, leftIndent=11, firstLineIndent=-11, spaceAfter=6)
    meta_style = ParagraphStyle("ResumeMeta", parent=base["Normal"], fontName="Helvetica-Oblique", fontSize=8, leading=11, textColor=palette["muted"], spaceAfter=1)
    footer_style = ParagraphStyle("ResumeFooter", parent=base["Normal"], fontName="Helvetica", fontSize=7.5, leading=10, textColor=palette["muted"])

    story: list = [
        Paragraph(escape(header["full_name"]), name_style),
    ]
    if header.get("headline"):
        story.append(Paragraph(escape(header["headline"]), headline_style))
    contact_parts = [
        header.get("email"), header.get("phone"), header.get("location"),
        header.get("linkedin_url"), header.get("github_url"),
    ]
    contact_line = "  •  ".join(escape(str(part)) for part in contact_parts if part)
    if contact_line:
        story.append(Paragraph(contact_line, contact_style))
    story.append(Spacer(1, 6))
    story.append(HRFlowable(width="100%", thickness=0.7, color=palette["line"], spaceBefore=2, spaceAfter=4))

    story.append(Paragraph("PROFILE", section_style))
    story.append(Paragraph(escape(summary), body_style))

    story.append(Paragraph("ACHIEVEMENT HIGHLIGHTS", section_style))
    for item in achievements:
        story.append(Paragraph("•&nbsp;&nbsp;" + escape(item["bullet"]), bullet_style))
        meta_bits = [part for part in [item.get("title"), item.get("organization"), _date_label(item.get("issue_date"))] if part]
        if meta_bits:
            story.append(Paragraph(escape(" · ".join(meta_bits)), meta_style))
            story.append(Spacer(1, 3))

    if skills:
        story.append(Paragraph("SKILLS", section_style))
        story.append(Paragraph(escape("  ·  ".join(skills)), body_style))

    story.append(Spacer(1, 14))
    story.append(HRFlowable(width="100%", thickness=0.5, color=palette["line"], spaceBefore=2, spaceAfter=5))
    story.append(
        Paragraph(
            escape(
                "Generated with Proofolio from certificates confirmed by the student. "
                "Proofolio does not independently authenticate certificates; skills reflect documented learning exposure."
            ),
            footer_style,
        )
    )
    doc.build(story)
    return buffer.getvalue()
