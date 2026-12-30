"""Private certificate storage: local filesystem for development, Supabase Storage for production."""
from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from ..config import settings
from ..security import create_file_token


class StorageError(RuntimeError):
    pass


class LocalStorage:
    backend = "local"

    def __init__(self, base_dir: str | Path):
        self.base = Path(base_dir).resolve()
        self.base.mkdir(parents=True, exist_ok=True)

    def _resolve(self, key: str) -> Path:
        target = (self.base / key).resolve()
        if self.base not in target.parents and target != self.base:
            raise StorageError("Invalid storage key.")
        return target

    def save(self, key: str, data: bytes, content_type: str) -> None:
        target = self._resolve(key)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)

    def read(self, key: str) -> bytes:
        target = self._resolve(key)
        if not target.exists():
            raise StorageError("Stored file was not found.")
        return target.read_bytes()

    def delete(self, key: str) -> None:
        target = self._resolve(key)
        if target.exists():
            target.unlink()


class SupabaseStorage:
    """Supabase Storage adapter using the service-role key on the server only."""

    backend = "supabase"

    def __init__(self, url: str, service_key: str, bucket: str):
        try:
            from supabase import create_client
        except ImportError as exc:  # pragma: no cover - dependency is in requirements
            raise StorageError("supabase package is not installed.") from exc
        self.bucket_name = bucket
        self.client = create_client(url, service_key)
        self.bucket = self.client.storage.from_(bucket)

    def save(self, key: str, data: bytes, content_type: str) -> None:
        try:
            self.bucket.upload(
                path=key,
                file=data,
                file_options={"content-type": content_type, "upsert": "false"},
            )
        except Exception as exc:  # noqa: BLE001 - normalize third-party errors
            raise StorageError("Could not store file in Supabase Storage.") from exc

    def read(self, key: str) -> bytes:
        try:
            return self.bucket.download(key)
        except Exception as exc:  # noqa: BLE001
            raise StorageError("Stored file was not found.") from exc

    def delete(self, key: str) -> None:
        try:
            self.bucket.remove([key])
        except Exception as exc:  # noqa: BLE001
            raise StorageError("Could not delete file from Supabase Storage.") from exc

    def create_signed_url(self, key: str, ttl_seconds: int) -> str:
        try:
            result = self.bucket.create_signed_url(key, ttl_seconds)
        except Exception as exc:  # noqa: BLE001
            raise StorageError("Could not create a signed download URL.") from exc
        url = result.get("signedURL") or result.get("signed_url") or result.get("signedUrl")
        if not url:
            raise StorageError("Storage provider did not return a signed URL.")
        return url


@lru_cache
def get_storage() -> LocalStorage | SupabaseStorage:
    if settings.storage_backend.lower() == "supabase":
        if not settings.supabase_configured:
            raise StorageError(
                "STORAGE_BACKEND=supabase requires SUPABASE_URL and SUPABASE_SERVICE_KEY."
            )
        return SupabaseStorage(settings.supabase_url, settings.supabase_service_key, settings.supabase_bucket)
    return LocalStorage(settings.local_storage_dir)


def create_certificate_url(cert) -> tuple[str, int]:
    """Create a short-lived download URL for a certificate document.

    Supabase returns a provider-signed URL. Local storage returns a same-origin
    endpoint protected by a short-lived HMAC-signed JWT token.
    """
    ttl = settings.signed_url_ttl_seconds
    storage = get_storage()
    if isinstance(storage, SupabaseStorage):
        return storage.create_signed_url(cert.storage_key, ttl), ttl
    token = create_file_token(str(cert.id), ttl)
    return f"/api/files/{cert.id}?token={token}", ttl
