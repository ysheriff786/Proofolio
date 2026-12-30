from fastapi import APIRouter, Response

from ..deps import CurrentUser, DbSession
from ..schemas import ResumeExportIn, ResumeGenerateIn, ResumeOut
from ..services.resume import export_resume_pdf, generate_resume_data

router = APIRouter(prefix="/api/resume", tags=["resume"])


@router.post("/generate", response_model=ResumeOut)
def generate(payload: ResumeGenerateIn, user: CurrentUser, db: DbSession) -> dict:
    return generate_resume_data(db, user, payload.certificate_ids, payload.role_slug)


@router.post("/export")
def export(payload: ResumeExportIn, user: CurrentUser, db: DbSession) -> Response:
    pdf = export_resume_pdf(db, user, payload)
    return Response(
        content=pdf,
        media_type="application/pdf",
        headers={
            "Content-Disposition": 'attachment; filename="Proofolio_Resume.pdf"',
            "Cache-Control": "no-store",
        },
    )
