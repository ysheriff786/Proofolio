"""Dashboard aggregation built only from the signed-in student's own records."""
from __future__ import annotations

from datetime import date, datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..constants import CERTIFICATE_CATEGORIES, SKILL_CATEGORIES
from ..models import CareerRole, Certificate, Portfolio, StudentProfile, User
from ..seed_data import SKILL_CATEGORY
from .career import role_coverage, skill_evidence_for_user
from .serializers import certificate_to_dict

_CATEGORY_ORDER = {name: index for index, name in enumerate(CERTIFICATE_CATEGORIES)}
_SKILL_CATEGORY_ORDER = {name: index for index, name in enumerate(SKILL_CATEGORIES)}
_VERIFICATION_LABELS = {
    "student_confirmed": "Confirmed by you",
    "unverified": "Needs your review",
    "issuer_verified": "Issuer verified",
}
_EXTRACTION_LABELS = {
    "completed": "AI extracted",
    "manual_required": "Manual review needed",
    "pending": "Not processed yet",
    "processing": "Processing",
    "failed": "Extraction failed",
}


def _last_months(count: int) -> list[tuple[int, int]]:
    now = datetime.now(timezone.utc)
    months: list[tuple[int, int]] = []
    year, month = now.year, now.month
    for _ in range(count):
        months.append((year, month))
        month -= 1
        if month == 0:
            month = 12
            year -= 1
    months.reverse()
    return months


def _month_label(year: int, month: int) -> str:
    return date(year, month, 1).strftime("%b %y")


def build_dashboard(db: Session, user: User) -> dict:
    certs = list(
        db.scalars(
            select(Certificate).where(Certificate.user_id == user.id).order_by(Certificate.created_at.desc())
        ).all()
    )
    evidence = skill_evidence_for_user(db, user.id)

    skill_counts: dict[str, int] = {}
    for cert in certs:
        for link in cert.skill_links:
            if link.skill.name in skill_counts:
                skill_counts[link.skill.name] += 1
            else:
                skill_counts[link.skill.name] = 1

    category_counts: dict[str, int] = {}
    for cert in certs:
        category_counts[cert.category] = category_counts.get(cert.category, 0) + 1
    category_distribution = [
        {"category": name, "count": category_counts.get(name, 0)}
        for name in sorted(CERTIFICATE_CATEGORIES, key=lambda item: _CATEGORY_ORDER[item])
        if category_counts.get(name, 0) > 0
    ]

    months = _last_months(8)
    timeline_counts = {key: 0 for key in months}
    for cert in certs:
        when = cert.issue_date or (cert.created_at.date() if cert.created_at else None)
        if when and (when.year, when.month) in timeline_counts:
            timeline_counts[(when.year, when.month)] += 1
    timeline = [
        {"month": _month_label(year, month), "certificates": timeline_counts[(year, month)]}
        for year, month in months
    ]

    # Group distinct evidenced skills by canonical category (custom skills fall under General).
    analytic_counts: dict[str, int] = {}
    for name in skill_counts:
        category = SKILL_CATEGORY.get(name, "General")
        analytic_counts[category] = analytic_counts.get(category, 0) + 1
    skill_analytics = [
        {"category": name, "skills": count}
        for name, count in sorted(
            analytic_counts.items(), key=lambda item: (_SKILL_CATEGORY_ORDER.get(item[0], 99), item[0])
        )
    ]
    top_skills = [
        {"name": name, "certificate_count": count}
        for name, count in sorted(skill_counts.items(), key=lambda item: (-item[1], item[0].casefold()))[:8]
    ]

    verification_counts: dict[str, int] = {}
    extraction_counts: dict[str, int] = {}
    for cert in certs:
        verification_counts[cert.verification_status] = verification_counts.get(cert.verification_status, 0) + 1
        extraction_counts[cert.extraction_status] = extraction_counts.get(cert.extraction_status, 0) + 1
    verification_breakdown = [
        {"status": status, "label": _VERIFICATION_LABELS.get(status, status), "count": count}
        for status, count in verification_counts.items()
    ]
    extraction_breakdown = [
        {"status": status, "label": _EXTRACTION_LABELS.get(status, status), "count": count}
        for status, count in extraction_counts.items()
    ]

    roles = list(db.scalars(select(CareerRole)).all())
    matches = []
    for role in roles:
        cov = role_coverage(role, evidence)
        matches.append(
            {
                "slug": role.slug,
                "name": role.name,
                "icon": role.icon,
                "coverage": cov["coverage"],
                "evidenced_count": cov["evidenced_count"],
                "required_count": cov["required_count"],
                "missing": cov["missing"],
                "formula": cov["formula"],
            }
        )
    matches.sort(key=lambda item: (-item["coverage"], -item["evidenced_count"], item["name"]))

    profile = db.get(StudentProfile, user.id)
    target_role = db.get(CareerRole, profile.target_role_id) if profile and profile.target_role_id else None
    chosen = None
    if target_role:
        chosen = next((m for m in matches if m["slug"] == target_role.slug), None)
    if chosen is None and matches:
        chosen = matches[0]
    career_preview = None
    if chosen:
        career_preview = {
            "role_slug": chosen["slug"],
            "role_name": chosen["name"],
            "coverage": chosen["coverage"],
            "evidenced_count": chosen["evidenced_count"],
            "required_count": chosen["required_count"],
            "formula": chosen["formula"],
            "is_target_role": bool(target_role and chosen["slug"] == target_role.slug),
            "missing_preview": chosen["missing"][:4],
            "top_matches": [
                {
                    "slug": m["slug"],
                    "name": m["name"],
                    "coverage": m["coverage"],
                    "evidenced_count": m["evidenced_count"],
                    "required_count": m["required_count"],
                }
                for m in matches[:3]
            ],
        }

    portfolio = db.scalar(select(Portfolio).where(Portfolio.user_id == user.id))
    public_cert_count = sum(1 for cert in certs if cert.is_public)

    confirmed = sum(1 for cert in certs if cert.verification_status in ("student_confirmed", "issuer_verified"))
    return {
        "stats": {
            "total_certificates": len(certs),
            "workshops": sum(1 for cert in certs if cert.category == "Workshop"),
            "internships": sum(1 for cert in certs if cert.category == "Internship"),
            "skills_count": len(skill_counts),
            "categories_count": len(category_counts),
            "confirmed_count": confirmed,
            "needs_review_count": len(certs) - confirmed,
            "public_certificates": public_cert_count,
        },
        "recent_certificates": [certificate_to_dict(cert) for cert in certs[:5]],
        "category_distribution": category_distribution,
        "timeline": timeline,
        "skill_analytics": skill_analytics,
        "top_skills": top_skills,
        "verification_breakdown": verification_breakdown,
        "extraction_breakdown": extraction_breakdown,
        "career_preview": career_preview,
        "portfolio": {
            "slug": portfolio.slug if portfolio else "",
            "is_public": bool(portfolio and portfolio.is_public),
            "selected_count": len(portfolio.certificates) if portfolio else 0,
        },
        "disclaimer": "Dashboard totals are calculated only from certificates saved in your own workspace. "
        "Demo accounts contain sample records, not real achievements.",
    }
