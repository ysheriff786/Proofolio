"""Text extraction from PDFs and certificate images."""
from __future__ import annotations

import io
import logging
import shutil
from pathlib import Path

from pypdf import PdfReader

from ..config import settings

logger = logging.getLogger(__name__)

MAX_TEXT_CHARS = 12_000


def _tesseract_available() -> bool:
    if settings.tesseract_cmd:
        return Path(settings.tesseract_cmd).exists()
    return shutil.which("tesseract") is not None


def ocr_status() -> dict:
    available = _tesseract_available()
    return {
        "tesseract_available": available,
        "note": (
            "Tesseract OCR is available for image certificates."
            if available
            else "Tesseract is not installed on the server; image OCR is unavailable and PDF text layers are still read."
        ),
    }


def _pdf_text(data: bytes) -> str:
    reader = PdfReader(io.BytesIO(data))
    parts: list[str] = []
    for page in reader.pages[:8]:
        try:
            parts.append(page.extract_text() or "")
        except Exception:  # noqa: BLE001 - one bad page should not fail the upload
            continue
    return "\n".join(parts).strip()


def _image_ocr(data: bytes) -> str:
    if not _tesseract_available():
        return ""
    try:
        import pytesseract
        from PIL import Image

        if settings.tesseract_cmd:
            pytesseract.pytesseract.tesseract_cmd = settings.tesseract_cmd
        image = Image.open(io.BytesIO(data))
        if image.mode not in ("RGB", "L"):
            image = image.convert("RGB")
        return pytesseract.image_to_string(image, lang="eng").strip()
    except Exception as exc:  # noqa: BLE001 - OCR failure must not break uploads
        logger.info("OCR unavailable for image: %s", type(exc).__name__)
        return ""


def extract_text(data: bytes, mime_type: str) -> tuple[str, str]:
    """Return (text, warning). Never raises for expected OCR/PDF issues."""
    text = ""
    warning = ""
    try:
        if mime_type == "application/pdf":
            text = _pdf_text(data)
            if not text:
                warning = "No selectable text found in this PDF. Scanned PDFs need manual review."
        elif mime_type.startswith("image/"):
            text = _image_ocr(data)
            if not text:
                warning = (
                    "Tesseract OCR is not available on this server, so the image text could not be read."
                    if not _tesseract_available()
                    else "No readable text was detected in this image."
                )
    except Exception as exc:  # noqa: BLE001
        logger.info("Text extraction failed: %s", type(exc).__name__)
        warning = "Automatic text extraction failed. You can still enter the certificate details manually."
    return text[:MAX_TEXT_CHARS], warning
