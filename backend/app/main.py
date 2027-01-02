from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from starlette.exceptions import HTTPException as StarletteHTTPException

from . import models  # noqa: F401 - ensure metadata is registered before create_all
from .config import settings
from .database import Base, SessionLocal, engine
from .routers import admin, auth, career, certificates, dashboard, portfolio, profile, resume, skills
from .services.ocr import ocr_status
from .services.seed import initialize_data
from .services.storage import StorageError, get_storage

logger = logging.getLogger(__name__)
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")

FRONTEND_DIST = Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if settings.auto_create_tables:
        Base.metadata.create_all(bind=engine)
    try:
        with SessionLocal() as db:
            initialize_data(db)
    except Exception:  # noqa: BLE001 - surface the error but do not crash the API process
        logger.exception("Startup seeding failed. The API will start without seeded data.")
    yield


app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    description="AI-powered student achievement and credential intelligence platform.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(_request: Request, exc: StarletteHTTPException):
    detail = exc.detail
    if not isinstance(detail, dict):
        detail = {"code": "http_error", "message": str(detail)}
    return JSONResponse(status_code=exc.status_code, content={"detail": detail}, headers=getattr(exc, "headers", None))


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_request: Request, exc: RequestValidationError):
    errors = exc.errors()
    first = errors[0] if errors else {}
    location = ".".join(str(part) for part in first.get("loc", ()) if part not in ("body", "query", "path"))
    message = str(first.get("msg", "Invalid input."))
    if message.startswith("Value error, "):
        message = message[len("Value error, "):]
    if location:
        message = f"{location}: {message}"
    return JSONResponse(
        status_code=422,
        content={"detail": {"code": "validation_error", "message": message, "errors": len(errors)}},
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    logger.exception("Unhandled error while processing %s %s", request.method, request.url.path)
    return JSONResponse(
        status_code=500,
        content={"detail": {"code": "server_error", "message": "Something went wrong on the server. Please try again."}},
    )


@app.get("/api/health", tags=["health"])
def health() -> dict:
    database_ok = True
    try:
        with SessionLocal() as db:
            db.execute(text("SELECT 1"))
    except Exception:  # noqa: BLE001 - health should report, not raise
        database_ok = False

    storage_backend = settings.storage_backend.lower()
    storage_ready = True
    try:
        get_storage()
    except StorageError:
        storage_ready = False

    return {
        "status": "ok" if database_ok else "degraded",
        "database": {"connected": database_ok, "engine": settings.database_uri.split(":", 1)[0]},
        "storage": {"backend": storage_backend, "ready": storage_ready},
        "ai": {"gemini_configured": settings.gemini_configured, "model": settings.gemini_model if settings.gemini_configured else None},
        "ocr": ocr_status(),
        "demo_mode": settings.demo_mode,
        "version": app.version,
    }


app.include_router(auth.router)
app.include_router(profile.router)
app.include_router(dashboard.router)
app.include_router(certificates.router)
app.include_router(certificates.file_router)
app.include_router(skills.router)
app.include_router(career.router)
app.include_router(portfolio.router)
app.include_router(resume.router)
app.include_router(admin.router)


def _register_frontend() -> None:
    index = FRONTEND_DIST / "index.html"
    assets = FRONTEND_DIST / "assets"
    if not index.exists():
        @app.get("/", include_in_schema=False)
        def api_root() -> dict:
            return {
                "name": settings.app_name,
                "version": app.version,
                "docs": "/docs",
                "health": "/api/health",
            }
        return

    if assets.exists():
        app.mount("/assets", StaticFiles(directory=assets), name="frontend-assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def spa_fallback(full_path: str):
        if full_path.startswith("api/"):
            return JSONResponse(
                status_code=404,
                content={"detail": {"code": "not_found", "message": "That API endpoint does not exist."}},
            )
        candidate = (FRONTEND_DIST / full_path).resolve()
        if full_path and (FRONTEND_DIST.resolve() in candidate.parents) and candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(index)


_register_frontend()
