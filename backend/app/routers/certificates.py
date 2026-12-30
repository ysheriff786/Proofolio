from __future__ import annotations

import hashlib
import logging
import uuid
from datetime import date, datetime, timezone
from pathlib import Path
from urllib.parse import quote

from fastapi import APIRouter, File, Form, Response, UploadFile, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..config import settings
from ..constants import ALLOWED_UPLOAD_TYPES, CERTIFICATE_CATEGORIES, DISCLAIMER_VERIFICATION
from ..deps import CurrentUser, DbSession
from ..errors import api_error
from ..models import Certificate, CertificateSkill, ExtractedCertificateData, Skill, User
from ..schemas import (
    CertificateDetailOut,
    CertificateListOut,
    CertificateOut,
    CertificateUpdate,
    ProcessOut,
    SignedUrlOut,
    SkillAddIn,
    VisibilityUpdate,
)
from ..security import FILE_SCOPE, decode_token
from ..seed_data import normalize_skill_name, skill_category
from ..services.extraction import clean_filename_title, run_extraction
from ..services.serializers import certificate_to_dict
from ..services.storage import StorageError, create_certificate_url, get_storage

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/certificates", tags=["certificates"])
file_router = APIRouter(prefix="/api/files", tags=["files"])


def _owned_cert(db: Session, user: User, certificate_id: uuid.UUID) -> Certificate:
    cert = db.scalar(
        select(Certificate).where(Certificate.id == certificate_id, Certificate.user_id == user.id)
    )
    if not cert:
        raise api_error(404, "certificate_not_found", "Certificate not found.")
    return cert


def _get_or_create_skill(db: Session, raw_name: str) -> Skill:
    name = normalize_skill_name(raw_name)[:60]
    existing = db.scalar(select(Skill).where(func.lower(Skill.name) == name.casefold()))
    if existing:
        return existing
    skill = Skill(id=uuid.uuid4(), name=name, category=skill_category(name))
    db.add(skill)
    db.flush()
    return skill


def _sync_skills(db: Session, cert: Certificate, names: list[str], source: str = "student") -> None:
    wanted: dict[str, str] = {}
    for raw in names:
        name = normalize_skill_name(raw)[:60]
        if len(name) >= 2 and name.casefold() not in wanted:
            wanted[name.casefold()] = name

    existing = {link.skill.name.casefold(): link for link in list(cert.skill_links)}
    for key, link in existing.items():
        if key not in wanted:
            cert.skill_links.remove(link)
    for key, name in wanted.items():
        if key not in existing:
            skill = _get_or_create_skill(db, name)
            cert.skill_links.append(CertificateSkill(skill=skill, source=source))
    db.flush()


def _mark_student_confirmed(cert: Certificate) -> None:
    cert.student_confirmed_at = datetime.now(timezone.utc)
    cert.verification_status = "student_confirmed"
    cert.data_source = (
        "ai_confirmed"
        if cert.extracted_data and cert.extracted_data.ai_status == "completed"
        else "manual"
    )


def _parse_upload_category(value: str | None) -> str:
    if not value:
        return "Other"
    cleaned = value.strip()
    if cleaned not in CERTIFICATE_CATEGORIES:
        raise api_error(400, "invalid_category", "Choose a valid certificate category.")
    return cleaned


def _parse_upload_date(value: str | None) -> date | None:
    if not value or not value.strip():
        return None
    try:
        parsed = date.fromisoformat(value.strip())
    except ValueError:
        raise api_error(400, "invalid_issue_date", "Issue date must use the YYYY-MM-DD format.") from None
    if parsed.year < 1950 or parsed.year > 2100:
        raise api_error(400, "invalid_issue_date", "Issue date is outside the supported range.")
    return parsed


def _validate_magic(data: bytes, mime_type: str) -> bool:
    if mime_type == "application/pdf":
        return data[:5] == b"%PDF-"
    if mime_type == "image/png":
        return data[:8] == b"\x89PNG\r\n\x1a\n"
    if mime_type == "image/jpeg":
        return data[:3] == b"\xff\xd8\xff"
    return False


@router.post("", response_model=CertificateOut, status_code=status.HTTP_201_CREATED)
async def upload_certificate(
    user: CurrentUser,
    db: DbSession,
    file: UploadFile = File(...),
    title: str = Form(default=""),
    organization: str = Form(default=""),
    category: str = Form(default=""),
    issue_date: str = Form(default=""),
    description: str = Form(default=""),
) -> dict:
    original_name = Path(file.filename or "").name
    if not original_name:
        raise api_error(400, "missing_filename", "The uploaded file needs a filename.")
    extension = Path(original_name).suffix.lower()
    if extension not in ALLOWED_UPLOAD_TYPES:
        raise api_error(400, "unsupported_file_type", "Only PDF, JPG and PNG certificates are accepted.")
    mime_type = ALLOWED_UPLOAD_TYPES[extension]

    max_bytes = settings.max_upload_mb * 1024 * 1024
    data = await file.read(max_bytes + 1)
    if not data:
        raise api_error(400, "empty_file", "The uploaded file is empty.")
    if len(data) > max_bytes:
        raise api_error(413, "file_too_large", f"Certificates must be {settings.max_upload_mb} MB or smaller.")
    if not _validate_magic(data, mime_type):
        raise api_error(400, "invalid_file_content", "The file content does not match a valid PDF, JPG or PNG.")

    cert_category = _parse_upload_category(category)
    parsed_date = _parse_upload_date(issue_date)
    digest = hashlib.sha256(data).hexdigest()
    duplicate = db.scalar(
        select(Certificate).where(Certificate.user_id == user.id, Certificate.file_hash == digest)
    )
    if duplicate:
        raise api_error(
            409,
            "duplicate_file",
            f"You already uploaded this file as “{duplicate.title or duplicate.file_name}”.",
            existing_certificate_id=str(duplicate.id),
        )

    cleaned_title = " ".join(title.split())[:300] or clean_filename_title(original_name) or "Untitled certificate"
    cleaned_org = " ".join(organization.split())[:200]
    cleaned_desc = description.strip()[:4000]

    cert_id = uuid.uuid4()
    storage_key = f"{user.id}/{cert_id}{extension}"
    try:
        storage = get_storage()
        storage.save(storage_key, data, mime_type)
    except StorageError:
        raise api_error(502, "storage_unavailable", "The file could not be stored right now. Please try again.") from None

    cert = Certificate(
        id=cert_id,
        user_id=user.id,
        title=cleaned_title,
        organization=cleaned_org,
        issue_date=parsed_date,
        category=cert_category,
        description=cleaned_desc,
        file_name=original_name[:300],
        storage_key=storage_key,
        mime_type=mime_type,
        file_size=len(data),
        file_hash=digest,
        extraction_status="pending",
    )
    try:
        db.add(cert)
        db.commit()
    except Exception:  # noqa: BLE001 - clean up the orphaned file on DB failure
        db.rollback()
        try:
            get_storage().delete(storage_key)
        except Exception:  # noqa: BLE001
            logger.warning("Could not clean up stored file after failed DB insert.")
        raise api_error(500, "upload_failed", "The certificate could not be saved. Please try again.") from None
    db.refresh(cert)
    return certificate_to_dict(cert)


@router.get("", response_model=CertificateListOut)
def list_certificates(
    user: CurrentUser,
    db: DbSession,
    q: str | None = None,
    category: str | None = None,
    year: int | None = None,
    sort: str = "newest",
) -> dict:
    certs = list(
        db.scalars(
            select(Certificate).where(Certificate.user_id == user.id).order_by(Certificate.created_at.desc())
        ).all()
    )
    query = (q or "").strip().casefold()
    if category:
        certs = [c for c in certs if c.category == category]
    if year:
        certs = [c for c in certs if c.issue_date and c.issue_date.year == year]
    if query:
        def matches(cert: Certificate) -> bool:
            haystack = " ".join(
                [cert.title, cert.organization, cert.description, cert.category]
                + [link.skill.name for link in cert.skill_links]
            ).casefold()
            return query in haystack

        certs = [c for c in certs if matches(c)]

    if sort == "oldest":
        certs.sort(key=lambda c: (c.issue_date or date.min, c.created_at))
    elif sort == "title":
        certs.sort(key=lambda c: (c.title or "").casefold())
    else:
        certs.sort(key=lambda c: (c.issue_date is not None, c.issue_date or date.min, c.created_at), reverse=True)
    return {"items": [certificate_to_dict(c) for c in certs], "total": len(certs)}


@router.get("/{certificate_id}", response_model=CertificateDetailOut)
def get_certificate(certificate_id: uuid.UUID, user: CurrentUser, db: DbSession) -> dict:
    cert = _owned_cert(db, user, certificate_id)
    return certificate_to_dict(cert, include_extracted=True)


@router.put("/{certificate_id}", response_model=CertificateDetailOut)
def update_certificate(
    certificate_id: uuid.UUID, payload: CertificateUpdate, user: CurrentUser, db: DbSession
) -> dict:
    cert = _owned_cert(db, user, certificate_id)
    fields = payload.model_fields_set
    content_fields = {"title", "organization", "issue_date", "category", "description", "skills"}

    if "title" in fields and payload.title is not None:
        cleaned = " ".join(payload.title.split())
        if not cleaned:
            raise api_error(400, "invalid_title", "Certificate title cannot be empty.")
        cert.title = cleaned[:300]
    if "organization" in fields and payload.organization is not None:
        cert.organization = " ".join(payload.organization.split())[:200]
    if "issue_date" in fields:
        cert.issue_date = payload.issue_date
    if "category" in fields and payload.category is not None:
        cert.category = payload.category.value
    if "description" in fields and payload.description is not None:
        cert.description = payload.description.strip()[:4000]
    if "skills" in fields and payload.skills is not None:
        _sync_skills(db, cert, payload.skills)
    if "is_public" in fields and payload.is_public is not None:
        cert.is_public = payload.is_public

    if payload.confirm or any(name in fields for name in content_fields):
        _mark_student_confirmed(cert)
    db.commit()
    db.refresh(cert)
    return certificate_to_dict(cert, include_extracted=True)


@router.delete("/{certificate_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_certificate(certificate_id: uuid.UUID, user: CurrentUser, db: DbSession) -> Response:
    cert = _owned_cert(db, user, certificate_id)
    storage_key = cert.storage_key
    db.delete(cert)
    db.commit()
    try:
        get_storage().delete(storage_key)
    except Exception:  # noqa: BLE001 - metadata removal must not be blocked by object cleanup
        logger.warning("Stored file cleanup failed for certificate %s", certificate_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{certificate_id}/process", response_model=ProcessOut)
def process_certificate(certificate_id: uuid.UUID, user: CurrentUser, db: DbSession) -> dict:
    cert = _owned_cert(db, user, certificate_id)
    try:
        file_bytes = get_storage().read(cert.storage_key)
    except StorageError:
        raise api_error(404, "file_missing", "The stored document could not be found.") from None

    cert.extraction_status = "processing"
    db.commit()

    try:
        result = run_extraction(file_bytes, cert.file_name, cert.mime_type, owner_name=user.full_name)
    except Exception:  # noqa: BLE001 - unexpected pipeline failure
        logger.exception("Certificate extraction pipeline failed for %s", certificate_id)
        cert.extraction_status = "failed"
        db.commit()
        raise api_error(500, "extraction_failed", "The extraction pipeline failed. You can still fill in the details manually.") from None

    values = result.fields.model_dump()
    if cert.extracted_data is None:
        cert.extracted_data = ExtractedCertificateData(
            raw_text=result.raw_text,
            extracted_json=values,
            ai_status=result.ai_status,
            model_used=result.model_used,
            error_message=result.error_message,
        )
    else:
        cert.extracted_data.raw_text = result.raw_text
        cert.extracted_data.extracted_json = values
        cert.extracted_data.ai_status = result.ai_status
        cert.extracted_data.model_used = result.model_used
        cert.extracted_data.error_message = result.error_message
    cert.extraction_status = result.extraction_status
    db.commit()
    return {
        "certificate_id": cert.id,
        "extraction_status": result.extraction_status,
        "ai_status": result.ai_status,
        "raw_text": result.raw_text,
        "extracted": result.fields,
        "model_used": result.model_used,
        "error_message": result.error_message,
        "manual_required": result.manual_required,
    }


@router.get("/{certificate_id}/file-url", response_model=SignedUrlOut)
def get_file_url(certificate_id: uuid.UUID, user: CurrentUser, db: DbSession) -> dict:
    cert = _owned_cert(db, user, certificate_id)
    try:
        url, ttl = create_certificate_url(cert)
    except StorageError:
        raise api_error(502, "signed_url_failed", "A secure preview link could not be created right now.") from None
    return {"url": url, "expires_in": ttl}


@router.patch("/{certificate_id}/visibility", response_model=CertificateOut)
def set_visibility(
    certificate_id: uuid.UUID, payload: VisibilityUpdate, user: CurrentUser, db: DbSession
) -> dict:
    cert = _owned_cert(db, user, certificate_id)
    cert.is_public = payload.is_public
    db.commit()
    db.refresh(cert)
    return certificate_to_dict(cert)


@router.post("/{certificate_id}/skills", response_model=CertificateDetailOut, status_code=status.HTTP_201_CREATED)
def add_skill(certificate_id: uuid.UUID, payload: SkillAddIn, user: CurrentUser, db: DbSession) -> dict:
    cert = _owned_cert(db, user, certificate_id)
    names = [link.skill.name for link in cert.skill_links] + [payload.name]
    _sync_skills(db, cert, names, source="student")
    _mark_student_confirmed(cert)
    db.commit()
    db.refresh(cert)
    return certificate_to_dict(cert, include_extracted=True)


@router.delete("/{certificate_id}/skills/{skill_id}", response_model=CertificateDetailOut)
def remove_skill(certificate_id: uuid.UUID, skill_id: uuid.UUID, user: CurrentUser, db: DbSession) -> dict:
    cert = _owned_cert(db, user, certificate_id)
    link = next((item for item in cert.skill_links if item.skill_id == skill_id), None)
    if not link:
        raise api_error(404, "skill_link_not_found", "That skill is not linked to this certificate.")
    cert.skill_links.remove(link)
    _mark_student_confirmed(cert)
    db.commit()
    db.refresh(cert)
    return certificate_to_dict(cert, include_extracted=True)


@file_router.get("/{certificate_id}")
def read_file(certificate_id: uuid.UUID, token: str, db: DbSession) -> Response:
    payload = decode_token(token)
    if (
        not payload
        or payload.get("scope") != FILE_SCOPE
        or payload.get("sub") != str(certificate_id)
    ):
        raise api_error(403, "invalid_link", "This document link is invalid or has expired.")
    cert = db.get(Certificate, certificate_id)
    if not cert:
        raise api_error(404, "certificate_not_found", "Certificate not found.")
    try:
        data = get_storage().read(cert.storage_key)
    except StorageError:
        raise api_error(404, "file_missing", "The stored document could not be found.") from None
    safe_name = quote(Path(cert.file_name).name[:200] or "certificate")
    return Response(
        content=data,
        media_type=cert.mime_type,
        headers={
            "Content-Disposition": f"inline; filename*=UTF-8''{safe_name}",
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )
