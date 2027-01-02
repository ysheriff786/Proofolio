import uuid
from typing import Annotated

from fastapi import Depends, Header, Request
from sqlalchemy.orm import Session

from .config import settings
from .database import get_db
from .errors import api_error
from .models import User
from .security import decode_token


def get_current_user(
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    authorization: Annotated[str | None, Header()] = None,
) -> User:
    token = request.cookies.get(settings.cookie_name)
    if not token and authorization and authorization.lower().startswith("bearer "):
        token = authorization[7:].strip()

    if not token:
        raise api_error(401, "not_authenticated", "Please sign in to continue.")

    payload = decode_token(token)
    if not payload or payload.get("type") != "access" or not payload.get("sub"):
        raise api_error(401, "invalid_session", "Your session is invalid or has expired. Please sign in again.")

    try:
        user_id = uuid.UUID(str(payload["sub"]))
    except (TypeError, ValueError):
        raise api_error(401, "invalid_session", "Your session is invalid. Please sign in again.") from None

    user = db.get(User, user_id)
    if not user:
        raise api_error(401, "invalid_session", "Your session is no longer valid. Please sign in again.")
    if not user.is_active:
        # Reject suspended accounts even when an older session cookie is still present.
        raise api_error(403, "account_suspended", "Your account has been suspended. Contact the administrator.")
    return user


def get_current_admin(user: Annotated[User, Depends(get_current_user)]) -> User:
    if user.role != "admin":
        raise api_error(403, "admin_required", "Administrator access is required.")
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]
CurrentAdmin = Annotated[User, Depends(get_current_admin)]
DbSession = Annotated[Session, Depends(get_db)]
