"""Server-side Gemini API access. API keys never leave the backend."""
from __future__ import annotations

import json
import logging
import re

import httpx

from ..config import settings

logger = logging.getLogger(__name__)

GEMINI_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"


class AIUnavailable(RuntimeError):
    pass


def gemini_configured() -> bool:
    return settings.gemini_configured


def extract_json_object(text: str) -> dict:
    cleaned = text.strip()
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s*```$", "", cleaned)
    start, end = cleaned.find("{"), cleaned.rfind("}")
    if start == -1 or end == -1 or end <= start:
        raise AIUnavailable("Gemini did not return a JSON object.")
    try:
        parsed = json.loads(cleaned[start : end + 1])
    except json.JSONDecodeError as exc:
        raise AIUnavailable("Gemini returned malformed JSON.") from exc
    if not isinstance(parsed, dict):
        raise AIUnavailable("Gemini returned an unexpected JSON shape.")
    return parsed


def gemini_json(prompt: str) -> dict:
    if not settings.gemini_configured:
        raise AIUnavailable("Gemini API key is not configured.")
    url = GEMINI_ENDPOINT.format(model=settings.gemini_model)
    payload = {
        "contents": [{"role": "user", "parts": [{"text": prompt}]}],
        "generationConfig": {
            "temperature": 0.1,
            "responseMimeType": "application/json",
        },
    }
    try:
        response = httpx.post(
            url,
            params={"key": settings.gemini_api_key},
            json=payload,
            timeout=settings.gemini_timeout_seconds,
        )
    except httpx.HTTPError as exc:
        raise AIUnavailable("Gemini request failed.") from exc

    if response.status_code != 200:
        logger.warning("Gemini returned HTTP %s", response.status_code)
        raise AIUnavailable("Gemini request was not successful.")

    try:
        data = response.json()
        parts = data["candidates"][0]["content"]["parts"]
        text = "".join(part.get("text", "") for part in parts)
    except (KeyError, IndexError, TypeError, ValueError) as exc:
        raise AIUnavailable("Gemini returned an empty response.") from exc
    return extract_json_object(text)
