from __future__ import annotations

import uuid

from fastapi import APIRouter
from sqlalchemy import select

from ..constants import DISCLAIMER_VERIFICATION
from ..deps import CurrentUser, DbSession
from ..errors import api_error
from ..models import Certificate, Portfolio, PortfolioCertificate, User
from ..schemas import (
    PortfolioUpdate,
    PublicCertificateOut,
    PublicPortfolioOut,
    SignedUrlOut,
)
from ..seed_data import SKILL_CATEGORY
from ..services.serializers import portfolio_to_dict
from ..services.slugs import unique_portfolio_slug
from ..services.storage import StorageError, create_certificate_url

router = APIRouter(prefix="/api/portfolio", tags=["portfolio"])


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
    if not portfolio or not portfolio.is_public:
        # Same response for missing and private portfolios so slugs are not enumerable.
        raise api_error(404, "portfolio_not_found", "This portfolio does not exist or is not public.")
    return portfolio


def _visible_links(portfolio: Portfolio):
    links = sorted(portfolio.certificates, key=lambda link: link.sort_order)
    return [link for link in links if link.certificate.is_public]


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


@router.get("/public/{slug}", response_model=PublicPortfolioOut)
def get_public_portfolio(slug: str, db: DbSession) -> dict:
    portfolio = _public_portfolio(db, slug)
    owner = portfolio.user
    visible = _visible_links(portfolio)

    skill_counts: dict[str, tuple[str, int]] = {}
    certificates: list[dict] = []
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

    skills = [
        {"name": name, "category": category, "certificate_count": count}
        for name, (category, count) in sorted(skill_counts.items(), key=lambda item: (-item[1][1], item[0].casefold()))
    ]
    return {
        "slug": portfolio.slug,
        "full_name": owner.full_name,
        "headline": portfolio.headline,
        "bio": portfolio.bio,
        "skills": skills,
        "certificates": certificates,
        "disclaimer": DISCLAIMER_VERIFICATION,
        "updated_at": portfolio.updated_at,
    }


@router.get("/public/{slug}/certificates/{certificate_id}/file-url", response_model=SignedUrlOut)
def get_public_file_url(slug: str, certificate_id: uuid.UUID, db: DbSession) -> dict:
    portfolio = _public_portfolio(db, slug)
    link = next((item for item in portfolio.certificates if item.certificate_id == certificate_id), None)
    if not link or not link.certificate.is_public:
        raise api_error(404, "document_not_public", "This document is not shared on the public portfolio.")
    try:
        url, ttl = create_certificate_url(link.certificate)
    except StorageError:
        raise api_error(502, "signed_url_failed", "A secure preview link could not be created right now.") from None
    return {"url": url, "expires_in": ttl}
