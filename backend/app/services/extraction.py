"""Certificate extraction pipeline: OCR -> Gemini -> validated structured fields, with manual fallback."""
from __future__ import annotations

import json
import logging
import re
from dataclasses import dataclass
from datetime import date
from pathlib import Path

from ..config import settings
from ..constants import CERTIFICATE_CATEGORIES
from ..schemas import ExtractedFields
from ..seed_data import infer_category, match_skills, normalize_skill_name
from .ai import AIUnavailable, gemini_json
from .ocr import extract_text

logger = logging.getLogger(__name__)

_MONTHS = {
    "january": 1, "jan": 1, "february": 2, "feb": 2, "march": 3, "mar": 3,
    "april": 4, "apr": 4, "may": 5, "june": 6, "jun": 6, "july": 7, "jul": 7,
    "august": 8, "aug": 8, "september": 9, "sep": 9, "sept": 9, "october": 10,
    "oct": 10, "november": 11, "nov": 11, "december": 12, "dec": 12,
}
_MONTH_PATTERN = "|".join(sorted(_MONTHS, key=len, reverse=True))

_KNOWN_ORGANIZATIONS = [
    "Amazon Web Services", "AWS", "Coursera", "Google", "Microsoft", "Meta", "IBM", "Cisco",
    "NPTEL", "Udemy", "edX", "AICTE", "NASSCOM", "Infosys", "TCS", "Wipro", "Dell", "Intel",
    "Oracle", "Salesforce", "Adobe", "HackerRank", "freeCodeCamp", "Great Learning",
    "Simplilearn", "LinkedIn Learning", "Stanford University", "MIT", "Harvard University",
]
_GENERIC_STEMS = {"certificate", "cert", "document", "scan", "image", "img", "upload", "photo", "file", "final", "copy"}


@dataclass
class ExtractionResult:
    fields: ExtractedFields
    raw_text: str
    ai_status: str
    model_used: str
    error_message: str
    extraction_status: str

    @property
    def manual_required(self) -> bool:
        return self.ai_status != "completed"


def _year_month_day(year: int, month: int, day: int) -> str | None:
    try:
        return date(year, month, day).isoformat()
    except ValueError:
        return None


def normalize_date(value: str | None) -> str | None:
    """Normalize common date phrases to YYYY-MM-DD. Returns None when not a real date."""
    if not value:
        return None
    text = str(value).strip()
    if not text:
        return None
    iso = re.match(r"^(\d{4})-(\d{2})-(\d{2})", text)
    if iso:
        return _year_month_day(int(iso.group(1)), int(iso.group(2)), int(iso.group(3)))
    named = _parse_named_date(text)
    if named:
        return named
    numeric = re.search(r"\b(\d{1,2})[/.](\d{1,2})[/.](\d{4})\b", text)
    if numeric:
        first, second, year = int(numeric.group(1)), int(numeric.group(2)), int(numeric.group(3))
        if second > 12 >= first:
            first, second = second, first
        return _year_month_day(year, second, first)
    return None


def _parse_named_date(text: str) -> str | None:
    day_first = re.search(
        rf"\b(\d{{1,2}})(?:st|nd|rd|th)?\s+({_MONTH_PATTERN}),?\s+(\d{{4}})\b", text, re.IGNORECASE
    )
    if day_first:
        return _year_month_day(
            int(day_first.group(3)), _MONTHS[day_first.group(2).lower()], int(day_first.group(1))
        )
    month_first = re.search(
        rf"\b({_MONTH_PATTERN})\s+(\d{{1,2}})(?:st|nd|rd|th)?,?\s+(\d{{4}})\b", text, re.IGNORECASE
    )
    if month_first:
        return _year_month_day(
            int(month_first.group(3)), _MONTHS[month_first.group(1).lower()], int(month_first.group(2))
        )
    month_year = re.search(rf"\b({_MONTH_PATTERN})\s+(\d{{4}})\b", text, re.IGNORECASE)
    if month_year:
        return _year_month_day(int(month_year.group(2)), _MONTHS[month_year.group(1).lower()], 1)
    return None


def find_date(*texts: str) -> str | None:
    for text in texts:
        if not text:
            continue
        iso = re.search(r"\b((?:19|20)\d{2})-(\d{2})-(\d{2})\b", text)
        if iso:
            found = _year_month_day(int(iso.group(1)), int(iso.group(2)), int(iso.group(3)))
            if found:
                return found
        named = _parse_named_date(text)
        if named:
            return named
        numeric = re.search(r"\b(\d{1,2})[/.](\d{1,2})[/.]((?:19|20)\d{2})\b", text)
        if numeric:
            first, second, year = int(numeric.group(1)), int(numeric.group(2)), int(numeric.group(3))
            if second > 12 >= first:
                first, second = second, first
            found = _year_month_day(year, second, first)
            if found:
                return found
    return None


_LEADING_NOISE = {"final", "scanned", "scan", "copy", "of", "certificate", "cert", "document", "upload", "file"}
_TRAILING_NOISE = {"final", "scan", "copy"}


def clean_filename_title(file_name: str) -> str:
    stem = Path(file_name).stem
    tokens = re.sub(r"[_\-]+", " ", stem).split()
    while len(tokens) > 1 and tokens[-1].casefold() in _TRAILING_NOISE:
        tokens.pop()
    while len(tokens) > 1 and tokens[0].casefold() in _LEADING_NOISE:
        tokens.pop(0)
    cleaned = " ".join(tokens)
    if cleaned.casefold() in _GENERIC_STEMS:
        return ""
    return cleaned[:150]


def _find_organization(raw_text: str) -> str:
    if not raw_text:
        return ""
    issued = re.search(
        r"\b(?:issued|awarded|presented|certified)\s+by\s+([A-Za-z][A-Za-z0-9&.,'\- ]{2,70})",
        raw_text,
        re.IGNORECASE,
    )
    if issued:
        candidate = re.split(r"[\n\r]", issued.group(1))[0].strip(" .,-")
        if len(candidate) >= 2:
            return candidate[:120]
    lowered = raw_text.casefold()
    for org in _KNOWN_ORGANIZATIONS:
        if re.search(r"(?<![a-z0-9])" + re.escape(org.casefold()) + r"(?![a-z0-9])", lowered):
            return org
    return ""


def heuristic_extract(raw_text: str, file_name: str, owner_name: str = "") -> ExtractedFields:
    title = clean_filename_title(file_name)
    text = raw_text or ""
    organization = _find_organization(text)
    issue_date = find_date(text) or find_date(Path(file_name).stem)
    category = infer_category(title, organization, text[:600])
    evidence = " ".join(part for part in [title, organization, text[:6000]] if part)
    skills = match_skills(evidence, limit=8)
    student_name = owner_name if owner_name and owner_name.casefold() in text.casefold() else ""
    if title and organization:
        description = f"{title} issued by {organization}."
    elif title:
        description = title
    else:
        description = ""
    return ExtractedFields(
        student_name=student_name,
        title=title,
        organization=organization,
        issue_date=issue_date,
        category=category if category in CERTIFICATE_CATEGORIES else "Other",
        description=description[:500],
        skills=skills,
    )


def validate_ai_fields(payload: dict, fallback: ExtractedFields) -> ExtractedFields:
    def text(key: str, limit: int) -> str:
        value = payload.get(key)
        return " ".join(str(value).split())[:limit] if value is not None else ""

    category = text("category", 40)
    if category not in CERTIFICATE_CATEGORIES:
        normalized = {c.casefold(): c for c in CERTIFICATE_CATEGORIES}.get(category.casefold())
        category = normalized or (fallback.category if fallback.category in CERTIFICATE_CATEGORIES else "Other")
    if category == "Other" and fallback.category != "Other":
        category = fallback.category

    issue_date = normalize_date(str(payload.get("issue_date") or "")) or fallback.issue_date

    raw_skills = payload.get("skills") or []
    skills: list[str] = []
    if isinstance(raw_skills, list):
        seen: set[str] = set()
        for item in raw_skills:
            if not isinstance(item, str):
                continue
            name = normalize_skill_name(item)[:60]
            if len(name) < 2 or not any(char.isalpha() for char in name) or name.casefold() in seen:
                continue
            seen.add(name.casefold())
            skills.append(name)
            if len(skills) >= 12:
                break
    if not skills:
        skills = fallback.skills

    return ExtractedFields(
        student_name=text("student_name", 120) or fallback.student_name,
        title=text("title", 300) or fallback.title,
        organization=text("organization", 200) or fallback.organization,
        issue_date=issue_date,
        category=category,
        description=text("description", 500) or fallback.description,
        skills=skills,
    )


def _build_prompt(raw_text: str, file_name: str, owner_name: str) -> str:
    categories = ", ".join(CERTIFICATE_CATEGORIES)
    return f"""You extract structured metadata from a student's certificate.
Return ONLY a JSON object with these keys:
student_name (string), title (string), organization (string), issue_date (YYYY-MM-DD string or null), category (one of: {categories}), description (string), skills (array of short skill names).

Strict grounding rules:
- Use only information supported by the OCR text, filename, or owner name hint.
- Never invent an issuing organization, date, student name, credential, or skill. Use an empty string or null when uncertain.
- student_name may only be returned if that name appears in the OCR text.
- skills must be specific capabilities explicitly evidenced by the certificate title or text (maximum 8). Do not list generic traits unless clearly stated.
- description is one factual sentence under 240 characters built only from the extracted details.
- issue_date must be a real calendar date. If only a year is shown, return null.

Owner name hint (use only if present in the OCR text): {owner_name or 'not provided'}
Filename: {file_name}
OCR text (may be empty):
\"\"\"
{raw_text[:8000]}
\"\"\"
"""


def run_extraction(
    file_bytes: bytes,
    file_name: str,
    mime_type: str,
    owner_name: str = "",
) -> ExtractionResult:
    raw_text, ocr_warning = extract_text(file_bytes, mime_type)
    fallback = heuristic_extract(raw_text, file_name, owner_name)

    if settings.gemini_configured:
        try:
            payload = gemini_json(_build_prompt(raw_text, file_name, owner_name))
            fields = validate_ai_fields(payload, fallback)
            return ExtractionResult(
                fields=fields,
                raw_text=raw_text,
                ai_status="completed",
                model_used=settings.gemini_model,
                error_message=ocr_warning,
                extraction_status="completed",
            )
        except AIUnavailable:
            logger.info("Gemini extraction unavailable; using manual fallback.")
            ai_error = "Gemini extraction was unavailable, so details were pre-filled heuristically. Please review everything."
        except Exception:  # noqa: BLE001 - never fail an upload because of AI
            logger.exception("Unexpected extraction error; using manual fallback.")
            ai_error = "Gemini extraction failed unexpectedly, so details were pre-filled heuristically. Please review everything."
        return ExtractionResult(
            fields=fallback,
            raw_text=raw_text,
            ai_status="manual_fallback",
            model_used="",
            error_message=" ".join(part for part in [ai_error, ocr_warning] if part),
            extraction_status="manual_required",
        )

    if ocr_warning:
        error = f"{ocr_warning} Gemini is not configured, so heuristic pre-fill was used."
    else:
        error = "Gemini is not configured, so details were pre-filled heuristically from text/filename. Please review everything."
    return ExtractionResult(
        fields=fallback,
        raw_text=raw_text,
        ai_status="manual_fallback",
        model_used="",
        error_message=error,
        extraction_status="manual_required",
    )
