from fastapi import APIRouter
from sqlalchemy import select

from ..deps import CurrentUser, DbSession
from ..models import CareerRole, StudentProfile
from ..schemas import CareerAnalyzeIn, CareerAnalyzeOut, CareerRoleOut
from ..services.career import analyze_role, list_roles, role_by_slug

router = APIRouter(prefix="/api/career", tags=["career"])


@router.get("/roles", response_model=list[CareerRoleOut])
def get_roles(db: DbSession) -> list[dict]:
    return list_roles(db)


@router.post("/analyze", response_model=CareerAnalyzeOut)
def analyze(payload: CareerAnalyzeIn, user: CurrentUser, db: DbSession) -> dict:
    result = analyze_role(db, user, payload.role_slug)

    profile = db.get(StudentProfile, user.id)
    role = role_by_slug(db, payload.role_slug)
    if role:
        if not profile:
            profile = StudentProfile(user_id=user.id)
            db.add(profile)
        if profile.target_role_id != role.id:
            profile.target_role_id = role.id
            db.commit()
    return result
