from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    app_name: str = "Proofolio API"
    environment: str = "development"
    database_url: str = "sqlite:///./proofolio.db"
    auto_create_tables: bool = True
    jwt_secret: str = "dev-only-secret-change-me-in-production-please"
    access_token_expire_minutes: int = 60 * 24 * 7
    cookie_name: str = "proofolio_session"
    cookie_secure: bool = False
    frontend_url: str = "http://localhost:5173"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Storage: "local" for development, "supabase" for production object storage
    storage_backend: str = "local"
    local_storage_dir: str = str(BASE_DIR / "storage")
    supabase_url: str = ""
    supabase_service_key: str = ""
    supabase_bucket: str = "certificates"

    # AI / OCR
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.0-flash"
    gemini_timeout_seconds: float = 30.0
    tesseract_cmd: str = ""

    # Limits and demo data
    max_upload_mb: int = 10
    signed_url_ttl_seconds: int = 300
    demo_mode: bool = False
    seed_demo_data: bool = False

    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def database_uri(self) -> str:
        url = self.database_url.strip()
        if url.startswith("postgres://"):
            return "postgresql+psycopg://" + url[len("postgres://"):]
        if url.startswith("postgresql://"):
            return "postgresql+psycopg://" + url[len("postgresql://"):]
        return url

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def gemini_configured(self) -> bool:
        return bool(self.gemini_api_key.strip())

    @property
    def supabase_configured(self) -> bool:
        return bool(self.supabase_url.strip() and self.supabase_service_key.strip())


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
