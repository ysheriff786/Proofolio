from fastapi import APIRouter

from ..deps import CurrentUser, DbSession
from ..services.dashboard import build_dashboard

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])


@router.get("")
def get_dashboard(user: CurrentUser, db: DbSession) -> dict:
    return build_dashboard(db, user)
