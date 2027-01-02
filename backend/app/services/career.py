"""Transparent career-gap analysis and persisted learning recommendations."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from ..errors import api_error
from ..models import CareerRole, Certificate, CertificateSkill, Recommendation, RoleSkill, Skill, User
from .serializers import role_to_dict


def role_by_slug(db: Session, slug: str) -> CareerRole | None:
    return db.scalar(select(CareerRole).where(CareerRole.slug == slug))


def list_roles(db: Session) -> list[dict]:
    roles = db.scalars(select(CareerRole)).all()
    order = {
        "full-stack-developer": 0,
        "frontend-developer": 1,
        "backend-developer": 2,
        "data-analyst": 3,
        "ai-ml-engineer": 4,
        "cybersecurity-analyst": 5,
    }
    return [role_to_dict(role) for role in sorted(roles, key=lambda r: (order.get(r.slug, 99), r.name))]


def skill_evidence_for_user(db: Session, user_id: uuid.UUID) -> dict[uuid.UUID, list[dict]]:
    rows = db.execute(
        select(CertificateSkill.skill_id, Certificate, CertificateSkill.source)
        .join(Certificate, Certificate.id == CertificateSkill.certificate_id)
        .where(Certificate.user_id == user_id)
    ).all()
    evidence: dict[uuid.UUID, list[dict]] = {}
    for skill_id, cert, source in rows:
        evidence.setdefault(skill_id, []).append(
            {
                "id": cert.id,
                "title": cert.title,
                "organization": cert.organization,
                "issue_date": cert.issue_date,
                "category": cert.category,
                "source": source,
            }
        )
    for certs in evidence.values():
        certs.sort(key=lambda c: (c["issue_date"] is None, -(c["issue_date"].toordinal() if c["issue_date"] else 0), c["title"]))
    return evidence


def role_coverage(role: CareerRole, evidence: dict[uuid.UUID, list[dict]]) -> dict:
    """Transparent coverage math shared by analysis and dashboard preview."""
    links = sorted((link for link in role.role_skills if link.required), key=lambda link: link.sort_order)
    evidenced = [link.skill.name for link in links if evidence.get(link.skill_id)]
    missing = [
        {"skill_id": link.skill_id, "name": link.skill.name}
        for link in links
        if not evidence.get(link.skill_id)
    ]
    required_count = len(links)
    evidenced_count = len(evidenced)
    coverage = round((evidenced_count / required_count) * 100, 1) if required_count else 0.0
    return {
        "required_count": required_count,
        "evidenced_count": evidenced_count,
        "coverage": coverage,
        "evidenced": evidenced,
        "missing": missing,
        "formula": f"{evidenced_count} of {required_count} required skills evidenced; "
        f"({evidenced_count} ÷ {required_count}) × 100 = {coverage:g}%",
    }


def _recommendation_body(role_name: str, skill_name: str) -> str:
    return (
        f"Build a small {role_name.lower()} project that applies {skill_name}. "
        "Document what you built, then add a certificate, course completion or assessed project that evidences it."
    )


def analyze_role(db: Session, user: User, role_slug: str) -> dict:
    role = role_by_slug(db, role_slug)
    if not role:
        raise api_error(404, "role_not_found", "That career role is not in the framework.")

    links = sorted(role.role_skills, key=lambda link: link.sort_order)
    required = [link for link in links if link.required]
    evidence = skill_evidence_for_user(db, user.id)

    evidenced: list[dict] = []
    missing: list[dict] = []
    supporting_certs: dict[uuid.UUID, dict] = {}

    for link in required:
        skill = link.skill
        certs = evidence.get(skill.id, [])
        if certs:
            evidenced.append(
                {
                    "skill_id": skill.id,
                    "name": skill.name,
                    "category": skill.category,
                    "certificates": certs,
                }
            )
            for cert in certs:
                entry = supporting_certs.setdefault(
                    cert["id"],
                    {
                        "id": cert["id"],
                        "title": cert["title"],
                        "organization": cert["organization"],
                        "issue_date": cert["issue_date"],
                        "category": cert["category"],
                        "_skills": set(),
                    },
                )
                entry["_skills"].add(skill.name)
        else:
            missing.append(
                {
                    "skill_id": skill.id,
                    "name": skill.name,
                    "category": skill.category,
                    "recommendation": _recommendation_body(role.name, skill.name),
                }
            )

    required_count = len(required)
    evidenced_count = len(evidenced)
    coverage = round((evidenced_count / required_count) * 100, 1) if required_count else 0.0
    formula = (
        f"{evidenced_count} of {required_count} required skills evidenced; "
        f"({evidenced_count} ÷ {required_count}) × 100 = {coverage:g}%"
    )

    learning_areas: list[dict] = []
    for item in missing:
        area = next((a for a in learning_areas if a["category"] == item["category"]), None)
        if not area:
            area = {"category": item["category"], "skills": []}
            learning_areas.append(area)
        area["skills"].append(item["name"])

    supporting = []
    for entry in sorted(
        supporting_certs.values(),
        key=lambda c: (c["issue_date"] is None, -(c["issue_date"].toordinal() if c["issue_date"] else 0)),
    ):
        supporting.append({**entry, "skills": sorted(entry["_skills"])})
        supporting[-1].pop("_skills", None)

    db.execute(delete(Recommendation).where(Recommendation.user_id == user.id, Recommendation.role_id == role.id))
    recommendations: list[dict] = []
    for index, item in enumerate(missing):
        recommendation = Recommendation(
            id=uuid.uuid4(),
            user_id=user.id,
            role_id=role.id,
            category="skill_gap",
            title=f"Build evidence for {item['name']}",
            body=item["recommendation"],
            priority=index + 1,
        )
        db.add(recommendation)
        recommendations.append(
            {
                "id": recommendation.id,
                "title": recommendation.title,
                "body": recommendation.body,
                "skill": item["name"],
                "priority": index + 1,
            }
        )
    db.commit()

    return {
        "role": role_to_dict(role),
        "required_count": required_count,
        "evidenced_count": evidenced_count,
        "coverage": coverage,
        "formula": formula,
        "evidenced": evidenced,
        "missing": missing,
        "learning_areas": learning_areas,
        "supporting_certificates": supporting,
        "recommendations": recommendations,
        "generated_at": datetime.now(timezone.utc),
    }
