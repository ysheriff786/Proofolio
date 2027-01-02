from fastapi import APIRouter
from sqlalchemy import select

from ..deps import CurrentUser, DbSession
from ..errors import api_error
from ..models import CareerRole, StudentProfile, User
from ..schemas import ProfileOut, ProfileUpdate
from ..services.serializers import profile_to_dict

router = APIRouter(prefix="/api/profile", tags=["profile"])


def _ensure_profile(db: DbSession, user: User) -> StudentProfile:
    profile = db.get(StudentProfile, user.id)
    if not profile:
        profile = StudentProfile(user_id=user.id)
        db.add(profile)
        db.flush()
    return profile


@router.get("", response_model=ProfileOut)
def get_profile(user: CurrentUser, db: DbSession) -> dict:
    profile = _ensure_profile(db, user)
    db.commit()
    return profile_to_dict(user, profile)


@router.put("", response_model=ProfileOut)
def update_profile(payload: ProfileUpdate, user: CurrentUser, db: DbSession) -> dict:
    profile = _ensure_profile(db, user)
    fields = payload.model_fields_set

    if "full_name" in fields and payload.full_name is not None:
        user.full_name = payload.full_name
    for field in (
        "headline",
        "bio",
        "university",
        "degree",
        "location",
        "phone",
        "linkedin_url",
        "github_url",
        "career_interests",
    ):
        if field in fields:
            value = getattr(payload, field)
            setattr(profile, field, (value or "").strip())
    if "graduation_year" in fields:
        profile.graduation_year = payload.graduation_year
    if "target_role_slug" in fields:
        slug = (payload.target_role_slug or "").strip()
        if not slug:
            profile.target_role_id = None
        else:
            role = db.scalar(select(CareerRole).where(CareerRole.slug == slug))
            if not role:
                raise api_error(400, "invalid_role", "Select a career role from the framework.")
            profile.target_role_id = role.id
    db.commit()
    db.refresh(profile)
    db.refresh(user)
    return profile_to_dict(user, profile)
