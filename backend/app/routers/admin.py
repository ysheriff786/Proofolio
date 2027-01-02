from __future__ import annotations

import uuid
from datetime import date, datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Query, Response, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import selectinload

from ..config import settings
from ..deps import CurrentAdmin, DbSession
from ..errors import api_error
from ..models import AuditLog, Certificate, Portfolio, User
from ..schemas import (
    AdminActivityOut,
    AdminMetricsOut,
    AdminSettingsOut,
    AdminUserDetailOut,
    AdminUserOut,
    AdminUsersOut,
    LoginIn,
    SuspendIn,
    UserOut,
)
from ..security import verify_password
from .auth import set_session_cookie

router = APIRouter(prefix="/api/admin", tags=["admin"])

CONFIRMED_STATUSES = ("student_confirmed", "issuer_verified")
VERIFICATION_LABELS = {
    "unverified": "Needs review",
    "student_confirmed": "Student confirmed",
    "issuer_verified": "Issuer verified",
}


# ---------------------------------------------------------------- auth


@router.post("/auth/login", response_model=UserOut)
def admin_login(payload: LoginIn, response: Response, db: DbSession) -> User:
    email = payload.email.strip().lower()
    user = db.scalar(select(User).where(func.lower(User.email) == email))
    if not user or not verify_password(payload.password, user.password_hash):
        raise api_error(401, "invalid_credentials", "Incorrect email or password.")
    if user.role != "admin":
        raise api_error(403, "admin_required", "This account does not have administrator access.")
    if not user.is_active:
        raise api_error(403, "account_suspended", "Your account has been suspended. Contact the administrator.")
    set_session_cookie(response, user)
    return user


@router.get("/auth/me", response_model=UserOut)
def admin_me(admin: CurrentAdmin) -> User:
    return admin


@router.post("/auth/logout", status_code=status.HTTP_204_NO_CONTENT)
def admin_logout(response: Response) -> Response:
    response.delete_cookie(key=settings.cookie_name, path="/")
    response.status_code = status.HTTP_204_NO_CONTENT
    return response


# ---------------------------------------------------------------- helpers


def _pages(total: int, per_page: int) -> int:
    return max(1, (total + per_page - 1) // per_page)


def _audit_to_dict(log: AuditLog) -> dict:
    return {
        "id": log.id,
        "action": log.action,
        "admin": (
            {"id": log.admin.id, "full_name": log.admin.full_name, "email": log.admin.email}
            if log.admin
            else None
        ),
        "target_user": (
            {
                "id": log.target_user.id,
                "full_name": log.target_user.full_name,
                "email": log.target_user.email,
            }
            if log.target_user
            else None
        ),
        "metadata": log.meta or {},
        "created_at": log.created_at,
    }


def _recent_activities(db: DbSession, limit: int) -> list[dict]:
    logs = db.scalars(
        select(AuditLog)
        .options(selectinload(AuditLog.admin), selectinload(AuditLog.target_user))
        .order_by(AuditLog.created_at.desc())
        .limit(limit)
    ).all()
    return [_audit_to_dict(log) for log in logs]


def _user_out(user: User, cert_count: int = 0, portfolio: Portfolio | None = None) -> dict:
    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "role": user.role,
        "is_active": user.is_active,
        "is_demo": user.is_demo,
        "created_at": user.created_at,
        "certificate_count": cert_count,
        "portfolio_slug": portfolio.slug if portfolio else None,
        "portfolio_public": bool(portfolio.is_public) if portfolio else False,
    }


def _user_summary(db: DbSession, user: User) -> dict:
    cert_count = db.scalar(
        select(func.count()).select_from(Certificate).where(Certificate.user_id == user.id)
    ) or 0
    portfolio = db.scalar(select(Portfolio).where(Portfolio.user_id == user.id))
    return _user_out(user, int(cert_count), portfolio)


def _parse_iso_date(value: str | None, field: str) -> str | None:
    if not value:
        return None
    try:
        return date.fromisoformat(value.strip()).isoformat()
    except ValueError:
        raise api_error(400, "invalid_date", f"{field} must use the YYYY-MM-DD format.") from None


# ---------------------------------------------------------------- metrics


@router.get("/metrics", response_model=AdminMetricsOut)
def get_metrics(admin: CurrentAdmin, db: DbSession) -> dict:
    student_filter = User.role == "student"
    total_students = db.scalar(select(func.count()).select_from(User).where(student_filter)) or 0
    active_students = (
        db.scalar(select(func.count()).select_from(User).where(student_filter, User.is_active.is_(True))) or 0
    )
    suspended_students = int(total_students) - int(active_students)
    total_certificates = db.scalar(select(func.count()).select_from(Certificate)) or 0
    published_portfolios = (
        db.scalar(select(func.count()).select_from(Portfolio).where(Portfolio.is_public.is_(True))) or 0
    )
    confirmed_certificates = (
        db.scalar(
            select(func.count())
            .select_from(Certificate)
            .where(Certificate.verification_status.in_(CONFIRMED_STATUSES))
        )
        or 0
    )

    rows = db.execute(
        select(func.date(User.created_at), func.count())
        .where(student_filter)
        .group_by(func.date(User.created_at))
    ).all()
    per_day = {str(day): int(count) for day, count in rows if day is not None}
    today = datetime.now(timezone.utc).date()
    trend = []
    for offset in range(13, -1, -1):
        day = (today - timedelta(days=offset)).isoformat()
        trend.append({"date": day, "count": per_day.get(day, 0)})

    status_rows = db.execute(
        select(Certificate.verification_status, func.count()).group_by(Certificate.verification_status)
    ).all()
    status_counts = {status: int(count) for status, count in status_rows}
    breakdown = [
        {"status": key, "label": label, "count": status_counts.get(key, 0)}
        for key, label in VERIFICATION_LABELS.items()
    ]

    recent_users = db.scalars(
        select(User).where(student_filter).order_by(User.created_at.desc()).limit(5)
    ).all()

    return {
        "total_students": int(total_students),
        "active_students": int(active_students),
        "suspended_students": suspended_students,
        "total_certificates": int(total_certificates),
        "published_portfolios": int(published_portfolios),
        "confirmed_certificates": int(confirmed_certificates),
        "registrations_trend": trend,
        "verification_breakdown": breakdown,
        "recent_registrations": [
            {
                "id": user.id,
                "full_name": user.full_name,
                "email": user.email,
                "is_active": user.is_active,
                "created_at": user.created_at,
            }
            for user in recent_users
        ],
        "recent_activities": _recent_activities(db, 8),
    }


# ---------------------------------------------------------------- users


@router.get("/users", response_model=AdminUsersOut)
def list_users(
    admin: CurrentAdmin,
    db: DbSession,
    q: str | None = Query(default=None, max_length=120),
    account_status: Literal["all", "active", "suspended"] = Query(default="all", alias="status"),
    sort: Literal["created_at_desc", "created_at_asc", "name_asc", "name_desc"] = "created_at_desc",
    date_from: str | None = Query(default=None),
    date_to: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    per_page: int = Query(default=10, ge=1, le=50),
) -> dict:
    conditions = [User.role == "student"]
    term = (q or "").strip()
    if term:
        pattern = f"%{term}%"
        conditions.append(or_(User.full_name.ilike(pattern), User.email.ilike(pattern)))
    if account_status == "active":
        conditions.append(User.is_active.is_(True))
    elif account_status == "suspended":
        conditions.append(User.is_active.is_(False))

    start = _parse_iso_date(date_from, "date_from")
    end = _parse_iso_date(date_to, "date_to")
    if start:
        conditions.append(func.date(User.created_at) >= start)
    if end:
        conditions.append(func.date(User.created_at) <= end)

    total = db.scalar(select(func.count()).select_from(User).where(*conditions)) or 0
    order = {
        "created_at_desc": User.created_at.desc(),
        "created_at_asc": User.created_at.asc(),
        "name_asc": func.lower(User.full_name).asc(),
        "name_desc": func.lower(User.full_name).desc(),
    }[sort]
    users = db.scalars(
        select(User).where(*conditions).order_by(order).offset((page - 1) * per_page).limit(per_page)
    ).all()
    ids = [user.id for user in users]

    cert_counts: dict[uuid.UUID, int] = {}
    portfolios: dict[uuid.UUID, Portfolio] = {}
    if ids:
        for user_id, count in db.execute(
            select(Certificate.user_id, func.count())
            .where(Certificate.user_id.in_(ids))
            .group_by(Certificate.user_id)
        ).all():
            cert_counts[user_id] = int(count)
        for portfolio in db.scalars(select(Portfolio).where(Portfolio.user_id.in_(ids))).all():
            portfolios[portfolio.user_id] = portfolio

    return {
        "items": [
            _user_out(user, cert_counts.get(user.id, 0), portfolios.get(user.id)) for user in users
        ],
        "total": int(total),
        "page": page,
        "per_page": per_page,
        "pages": _pages(int(total), per_page),
    }


@router.get("/users/{user_id}", response_model=AdminUserDetailOut)
def get_user_detail(user_id: uuid.UUID, admin: CurrentAdmin, db: DbSession) -> dict:
    user = db.get(User, user_id)
    if not user:
        raise api_error(404, "user_not_found", "That user account could not be found.")
    profile = user.profile
    portfolio = db.scalar(select(Portfolio).where(Portfolio.user_id == user.id))
    certs = db.scalars(
        select(Certificate).where(Certificate.user_id == user.id).order_by(Certificate.created_at.desc())
    ).all()
    role = profile.target_role if profile and profile.target_role_id else None
    return {
        "user": _user_out(user, len(certs), portfolio),
        "profile": (
            {
                "headline": profile.headline,
                "bio": profile.bio,
                "university": profile.university,
                "degree": profile.degree,
                "graduation_year": profile.graduation_year,
                "location": profile.location,
                "phone": profile.phone,
                "linkedin_url": profile.linkedin_url,
                "github_url": profile.github_url,
                "career_interests": profile.career_interests,
                "target_role_name": role.name if role else None,
            }
            if profile
            else None
        ),
        "certificates": [
            {
                "id": cert.id,
                "title": cert.title,
                "organization": cert.organization,
                "issue_date": cert.issue_date,
                "category": cert.category,
                "verification_status": cert.verification_status,
                "is_public": cert.is_public,
                "created_at": cert.created_at,
            }
            for cert in certs
        ],
        "portfolio": (
            {
                "slug": portfolio.slug,
                "headline": portfolio.headline,
                "bio": portfolio.bio,
                "is_public": portfolio.is_public,
                "selected_count": len(portfolio.certificates),
                "updated_at": portfolio.updated_at,
            }
            if portfolio
            else None
        ),
    }


@router.post("/users/{user_id}/suspend", response_model=AdminUserOut)
def suspend_user(user_id: uuid.UUID, payload: SuspendIn, admin: CurrentAdmin, db: DbSession) -> dict:
    user = db.get(User, user_id)
    if not user:
        raise api_error(404, "user_not_found", "That user account could not be found.")
    if user.id == admin.id:
        raise api_error(400, "cannot_suspend_self", "You cannot suspend your own account.")
    if user.role == "admin":
        raise api_error(400, "cannot_suspend_admin", "Administrator accounts cannot be suspended from the portal.")
    if not user.is_active:
        raise api_error(409, "already_suspended", "This account is already suspended.")
    user.is_active = False
    reason = (payload.reason or "").strip()
    db.add(
        AuditLog(
            admin_id=admin.id,
            action="user.suspended",
            target_user_id=user.id,
            meta={"reason": reason} if reason else {},
        )
    )
    db.commit()
    db.refresh(user)
    return _user_summary(db, user)


@router.post("/users/{user_id}/reactivate", response_model=AdminUserOut)
def reactivate_user(user_id: uuid.UUID, admin: CurrentAdmin, db: DbSession) -> dict:
    user = db.get(User, user_id)
    if not user:
        raise api_error(404, "user_not_found", "That user account could not be found.")
    if user.role == "admin":
        raise api_error(400, "cannot_modify_admin", "Administrator accounts cannot be changed from the portal.")
    if user.is_active:
        raise api_error(409, "already_active", "This account is already active.")
    user.is_active = True
    db.add(AuditLog(admin_id=admin.id, action="user.reactivated", target_user_id=user.id, meta={}))
    db.commit()
    db.refresh(user)
    return _user_summary(db, user)


# ---------------------------------------------------------------- activity & settings


@router.get("/activity", response_model=AdminActivityOut)
def list_activity(
    admin: CurrentAdmin,
    db: DbSession,
    action: str | None = Query(default=None, max_length=80),
    page: int = Query(default=1, ge=1),
    per_page: int = Query(default=15, ge=1, le=50),
) -> dict:
    conditions = []
    if action and action.strip() and action.strip() != "all":
        conditions.append(AuditLog.action == action.strip())
    total = db.scalar(select(func.count()).select_from(AuditLog).where(*conditions)) or 0
    logs = db.scalars(
        select(AuditLog)
        .options(selectinload(AuditLog.admin), selectinload(AuditLog.target_user))
        .where(*conditions)
        .order_by(AuditLog.created_at.desc())
        .offset((page - 1) * per_page)
        .limit(per_page)
    ).all()
    return {
        "items": [_audit_to_dict(log) for log in logs],
        "total": int(total),
        "page": page,
        "per_page": per_page,
        "pages": _pages(int(total), per_page),
    }


@router.get("/settings", response_model=AdminSettingsOut)
def get_settings(admin: CurrentAdmin) -> dict:
    return {
        "app_name": settings.app_name,
        "environment": settings.environment,
        "demo_mode": settings.demo_mode,
        "storage_backend": settings.storage_backend.lower(),
        "ai_configured": settings.gemini_configured,
        "session_ttl_minutes": settings.access_token_expire_minutes,
        "signed_url_ttl_seconds": settings.signed_url_ttl_seconds,
        "database_engine": settings.database_uri.split(":", 1)[0],
    }
