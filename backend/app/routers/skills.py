from fastapi import APIRouter
from sqlalchemy.orm import Session

from ..constants import DISCLAIMER_SKILLS, SKILL_CATEGORIES
from ..deps import CurrentUser, DbSession
from ..models import Skill
from ..schemas import SkillListOut
from ..services.career import skill_evidence_for_user

router = APIRouter(prefix="/api/skills", tags=["skills"])

_CATEGORY_ORDER = {name: index for index, name in enumerate(SKILL_CATEGORIES)}


def list_user_skills(db: Session, user, q: str | None = None) -> list[dict]:
    evidence = skill_evidence_for_user(db, user.id)
    items: list[dict] = []
    query = (q or "").strip().casefold()
    for skill_id, certs in evidence.items():
        skill = db.get(Skill, skill_id)
        if not skill:
            continue
        entry = {
            "id": skill.id,
            "name": skill.name,
            "category": skill.category,
            "description": skill.description,
            "certificates": certs,
        }
        if query:
            haystack = " ".join(
                [skill.name, skill.category] + [f"{c['title']} {c['organization']}" for c in certs]
            ).casefold()
            if query not in haystack:
                continue
        items.append(entry)
    items.sort(key=lambda item: (_CATEGORY_ORDER.get(item["category"], 99), item["name"].casefold()))
    return items


@router.get("", response_model=SkillListOut)
def get_skills(user: CurrentUser, db: DbSession, q: str | None = None) -> dict:
    items = list_user_skills(db, user, q)
    return {"items": items, "total": len(items), "disclaimer": DISCLAIMER_SKILLS}
