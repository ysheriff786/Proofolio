"""Public portfolio slug helpers."""
from __future__ import annotations

import re
import unicodedata
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import Portfolio


def _base_slug(value: str) -> str:
    normalized = unicodedata.normalize("NFKD", value or "").encode("ascii", "ignore").decode("ascii")
    slug = re.sub(r"[^a-z0-9]+", "-", normalized.lower()).strip("-")
    slug = re.sub(r"-{2,}", "-", slug)[:28].strip("-")
    if len(slug) < 3:
        slug = f"{slug or 'student'}-portfolio"
    return slug[:28].strip("-") or "student"


def unique_portfolio_slug(
    db: Session, base: str, exclude_portfolio_id: uuid.UUID | None = None
) -> str:
    root = _base_slug(base)
    candidate = root
    suffix = 2
    while True:
        statement = select(Portfolio).where(Portfolio.slug == candidate)
        existing = db.scalar(statement)
        if not existing or (exclude_portfolio_id and existing.id == exclude_portfolio_id):
            return candidate
        tail = f"-{suffix}"
        candidate = f"{root[: 28 - len(tail)]}{tail}"
        suffix += 1
