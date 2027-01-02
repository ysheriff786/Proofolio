from __future__ import annotations

import uuid
from datetime import date
from urllib.parse import urlsplit

from fastapi import APIRouter, Response
from sqlalchemy import select

from ..constants import DISCLAIMER_VERIFICATION
from ..deps import CurrentUser, DbSession
from ..errors import api_error
from ..models import Certificate, Portfolio, PortfolioCertificate, User
from ..schemas import (
    PortfolioUpdate,
    PublicPortfolioOut,
    SignedUrlOut,
)
from ..seed_data import SKILL_CATEGORY
from ..services.resume import export_public_resume_pdf
from ..services.serializers import portfolio_to_dict
from ..services.slugs import unique_portfolio_slug
from ..services.storage import StorageError, create_certificate_url

router = APIRouter(prefix="/api/portfolio", tags=["portfolio"])

CONFIRMED_STATUSES = ("student_confirmed", "issuer_verified")


def _ensure_portfolio(db: DbSession, user: User) -> Portfolio:
    portfolio = db.scalar(select(Portfolio).where(Portfolio.user_id == user.id))
    if not portfolio:
        portfolio = Portfolio(user_id=user.id, slug=unique_portfolio_slug(db, user.full_name))
        db.add(portfolio)
        db.commit()
        db.refresh(portfolio)
    return portfolio


def _public_portfolio(db: DbSession, slug: str) -> Portfolio:
    normalized = (slug or "").strip().lower()
    portfolio = db.scalar(select(Portfolio).where(Portfolio.slug == normalized))
    if not portfolio or not portfolio.is_public or not portfolio.user.is_active:
        # Same response for missing, private and suspended portfolios so slugs are not enumerable.
        raise api_error(404, "portfolio_not_found", "This portfolio does not exist or is not public.")
    return portfolio


def _visible_links(portfolio: Portfolio):
    links = sorted(portfolio.certificates, key=lambda link: link.sort_order)
    return [link for link in links if link.certificate.is_public]


def _safe_public_url(url: str, domain: str) -> str:
    # Legacy rows were saved before stricter validation; re-check before exposing publicly.
    if not url:
        return ""
    parsed = urlsplit(url.strip())
    if parsed.scheme not in ("http", "https") or not parsed.hostname or parsed.username:
        return ""
    host = parsed.hostname.lower().rstrip(".")
    if host != domain and not host.endswith("." + domain):
        return ""
    return url.strip()


@router.get("")
def get_portfolio(user: CurrentUser, db: DbSession) -> dict:
    return portfolio_to_dict(_ensure_portfolio(db, user))


@router.put("")
def update_portfolio(payload: PortfolioUpdate, user: CurrentUser, db: DbSession) -> dict:
    portfolio = _ensure_portfolio(db, user)

    slug = payload.slug.strip().lower()
    clash = db.scalar(select(Portfolio).where(Portfolio.slug == slug, Portfolio.id != portfolio.id))
    if clash:
        raise api_error(409, "slug_taken", "That portfolio link is already taken. Try a different one.")

    requested_ids = list(dict.fromkeys(payload.certificate_ids))
    owned: dict[uuid.UUID, Certificate] = {}
    if requested_ids:
        rows = db.scalars(
            select(Certificate).where(Certificate.user_id == user.id, Certificate.id.in_(requested_ids))
        ).all()
        owned = {cert.id: cert for cert in rows}
        missing = [str(cid) for cid in requested_ids if cid not in owned]
        if missing:
            raise api_error(
                400, "invalid_certificates", "Only certificates in your own locker can be shown in your portfolio."
            )

    portfolio.slug = slug
    portfolio.headline = payload.headline
    portfolio.bio = payload.bio
    portfolio.is_public = payload.is_public
    for field in (
        "show_about",
        "show_education",
        "show_skills",
        "show_certificates",
        "show_github",
        "show_linkedin",
        "show_timeline",
        "show_location",
    ):
        setattr(portfolio, field, getattr(payload, field))

    existing = {link.certificate_id: link for link in list(portfolio.certificates)}
    for cert_id, link in existing.items():
        if cert_id not in owned:
            portfolio.certificates.remove(link)
    for index, cert_id in enumerate(requested_ids):
        if cert_id in existing:
            existing[cert_id].sort_order = index
        else:
            portfolio.certificates.append(PortfolioCertificate(certificate=owned[cert_id], sort_order=index))
    db.commit()
    db.refresh(portfolio)
    return portfolio_to_dict(portfolio)


@router.get("/preview", response_model=PublicPortfolioOut)
def preview_portfolio(user: CurrentUser, db: DbSession) -> dict:
    # Lets the owner see their public page before publishing; same payload as the public endpoint.
    return _assemble_public(_ensure_portfolio(db, user))


@router.get("/public/{slug}", response_model=PublicPortfolioOut)
def get_public_portfolio(slug: str, db: DbSession) -> dict:
    return _assemble_public(_public_portfolio(db, slug))


def _assemble_public(portfolio: Portfolio) -> dict:
    owner = portfolio.user
    profile = owner.profile
    visible = _visible_links(portfolio)

    skill_counts: dict[str, tuple[str, int]] = {}
    certificates: list[dict] = []
    timeline: list[dict] = []
    for link in visible:
        cert = link.certificate
        skill_names: list[str] = []
        for skill_link in cert.skill_links:
            name = skill_link.skill.name
            skill_names.append(name)
            category = SKILL_CATEGORY.get(name, skill_link.skill.category or "General")
            current = skill_counts.get(name)
            skill_counts[name] = (category, (current[1] if current else 0) + 1)
        certificates.append(
            {
                "id": cert.id,
                "title": cert.title,
                "organization": cert.organization,
                "issue_date": cert.issue_date,
                "category": cert.category,
                "description": cert.description,
                "skills": sorted(skill_names, key=str.casefold),
                "verification_status": cert.verification_status,
            }
        )
        timeline.append(
            {
                "title": cert.title,
                "organization": cert.organization,
                "issue_date": cert.issue_date,
                "category": cert.category,
            }
        )

    timeline.sort(key=lambda item: (item["issue_date"] is not None, item["issue_date"] or date.min), reverse=True)

    skills = [
        {"name": name, "category": category, "certificate_count": count}
        for name, (category, count) in sorted(skill_counts.items(), key=lambda item: (-item[1][1], item[0].casefold()))
    ]

    show_about = portfolio.show_about
    show_education = portfolio.show_education
    public_certs = certificates if portfolio.show_certificates else []
    confirmed_public = [
        link.certificate
        for link in visible
        if link.certificate.verification_status in CONFIRMED_STATUSES
    ]
    return {
        "slug": portfolio.slug,
        "full_name": owner.full_name,
        "headline": portfolio.headline,
        "bio": portfolio.bio if show_about else "",
        "location": (profile.location if profile else "") if portfolio.show_location else "",
        "university": (profile.university if profile else "") if show_education else "",
        "degree": (profile.degree if profile else "") if show_education else "",
        "graduation_year": (profile.graduation_year if profile else None) if show_education else None,
        "career_interests": (profile.career_interests if profile else "") if show_about else "",
        "github_url": _safe_public_url(profile.github_url if profile else "", "github.com")
        if portfolio.show_github
        else "",
        "linkedin_url": _safe_public_url(profile.linkedin_url if profile else "", "linkedin.com")
        if portfolio.show_linkedin
        else "",
        "skills": skills if portfolio.show_skills else [],
        "certificates": public_certs,
        "timeline": timeline if portfolio.show_timeline else [],
        "has_resume": bool(portfolio.show_certificates and confirmed_public),
        "disclaimer": DISCLAIMER_VERIFICATION,
        "updated_at": portfolio.updated_at,
    }


@router.get("/public/{slug}/resume")
def get_public_resume(slug: str, db: DbSession) -> Response:
    portfolio = _public_portfolio(db, slug)
    if not portfolio.show_certificates:
        raise api_error(404, "resume_not_available", "This portfolio does not offer a public resume.")
    confirmed = [
        link.certificate
        for link in _visible_links(portfolio)
        if link.certificate.verification_status in CONFIRMED_STATUSES
    ]
    if not confirmed:
        raise api_error(404, "resume_not_available", "This portfolio does not offer a public resume.")
    pdf = export_public_resume_pdf(portfolio.user, confirmed)
    return Response(
        content=pdf,
        media_type="application/pdf",
        headers={
            "Content-Disposition": 'inline; filename="Proofolio_Public_Resume.pdf"',
            "Cache-Control": "no-store",
        },
    )


@router.get("/public/{slug}/certificates/{certificate_id}/file-url", response_model=SignedUrlOut)
def get_public_file_url(slug: str, certificate_id: uuid.UUID, db: DbSession) -> dict:
    portfolio = _public_portfolio(db, slug)
    link = next((item for item in portfolio.certificates if item.certificate_id == certificate_id), None)
    if not portfolio.show_certificates or not link or not link.certificate.is_public:
        raise api_error(404, "document_not_public", "This document is not shared on the public portfolio.")
    try:
        url, ttl = create_certificate_url(link.certificate)
    except StorageError:
        raise api_error(502, "signed_url_failed", "A secure preview link could not be created right now.") from None
    return {"url": url, "expires_in": ttl}
