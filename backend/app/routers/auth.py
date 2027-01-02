from fastapi import APIRouter, Response, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from ..config import settings
from ..deps import CurrentUser, DbSession
from ..errors import api_error
from ..models import Portfolio, StudentProfile, User
from ..schemas import ChangePasswordIn, LoginIn, MessageOut, RegisterIn, UserOut
from ..security import create_access_token, hash_password, verify_password
from ..services.seed import DEMO_EMAIL
from ..services.slugs import unique_portfolio_slug

router = APIRouter(prefix="/api/auth", tags=["auth"])


def set_session_cookie(response: Response, user: User) -> None:
    token = create_access_token(str(user.id))
    response.set_cookie(
        key=settings.cookie_name,
        value=token,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        max_age=settings.access_token_expire_minutes * 60,
        path="/",
    )


@router.post("/register", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterIn, response: Response, db: DbSession) -> User:
    email = payload.email.strip().lower()
    exists = db.scalar(select(User).where(func.lower(User.email) == email))
    if exists:
        raise api_error(409, "email_in_use", "An account with this email already exists. Try signing in.")

    user = User(
        email=email,
        password_hash=hash_password(payload.password),
        full_name=payload.full_name,
        # Public registration can only ever create active student accounts.
        role="student",
        is_active=True,
    )
    db.add(user)
    try:
        db.flush()
        db.add(StudentProfile(user_id=user.id))
        db.add(Portfolio(user_id=user.id, slug=unique_portfolio_slug(db, user.full_name)))
        db.commit()
    except IntegrityError:
        db.rollback()
        raise api_error(409, "email_in_use", "An account with this email already exists. Try signing in.")
    db.refresh(user)
    set_session_cookie(response, user)
    return user


@router.post("/login", response_model=UserOut)
def login(payload: LoginIn, response: Response, db: DbSession) -> User:
    email = payload.email.strip().lower()
    user = db.scalar(select(User).where(func.lower(User.email) == email))
    if not user or not verify_password(payload.password, user.password_hash):
        raise api_error(401, "invalid_credentials", "Incorrect email or password.")
    if not user.is_active:
        raise api_error(403, "account_suspended", "Your account has been suspended. Contact the administrator.")
    set_session_cookie(response, user)
    return user


@router.post("/demo-login", response_model=UserOut)
def demo_login(response: Response, db: DbSession) -> User:
    if not settings.demo_mode:
        raise api_error(404, "demo_disabled", "Demo mode is disabled on this server.")
    user = db.scalar(select(User).where(User.email == DEMO_EMAIL, User.is_demo.is_(True)))
    if not user or not user.is_active:
        raise api_error(404, "demo_unavailable", "The demo workspace is not available right now.")
    set_session_cookie(response, user)
    return user


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(response: Response) -> Response:
    response.delete_cookie(key=settings.cookie_name, path="/")
    response.status_code = status.HTTP_204_NO_CONTENT
    return response


@router.get("/me", response_model=UserOut)
def me(user: CurrentUser) -> User:
    return user


@router.post("/change-password", response_model=MessageOut)
def change_password(payload: ChangePasswordIn, user: CurrentUser, db: DbSession) -> dict:
    if not verify_password(payload.current_password, user.password_hash):
        raise api_error(400, "invalid_current_password", "Your current password is incorrect.")
    if payload.current_password == payload.new_password:
        raise api_error(400, "password_unchanged", "Choose a password that is different from your current one.")
    user.password_hash = hash_password(payload.new_password)
    db.commit()
    return {"message": "Password updated. Use your new password the next time you sign in."}
