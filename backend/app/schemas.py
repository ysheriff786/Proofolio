from datetime import date, datetime
from typing import Literal
from urllib.parse import urlsplit
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from .constants import Category


def _clean_text(value: str) -> str:
    return " ".join(value.split())


def _clean_social_url(value: str | None, label: str, domain: str) -> str:
    if value is None or value.strip() == "":
        return ""
    value = value.strip()
    parsed = urlsplit(value)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise ValueError(f"{label} must be an http:// or https:// URL")
    if parsed.username or parsed.password:
        raise ValueError(f"{label} URL must not contain credentials")
    host = parsed.hostname.lower().rstrip(".")
    if host != domain and not host.endswith("." + domain):
        raise ValueError(f"{label} URL must be on {domain}")
    return value


class RegisterIn(BaseModel):
    full_name: str = Field(min_length=2, max_length=80)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)

    @field_validator("full_name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        cleaned = _clean_text(value)
        if len(cleaned) < 2:
            raise ValueError("Full name must be at least 2 characters.")
        return cleaned


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class ChangePasswordIn(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


class UserOut(BaseModel):
    id: UUID
    email: EmailStr
    full_name: str
    is_demo: bool
    role: str
    is_active: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ProfileUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=80)
    headline: str | None = Field(default=None, max_length=140)
    bio: str | None = Field(default=None, max_length=1500)
    university: str | None = Field(default=None, max_length=160)
    degree: str | None = Field(default=None, max_length=160)
    graduation_year: int | None = Field(default=None, ge=1950, le=2100)
    location: str | None = Field(default=None, max_length=120)
    phone: str | None = Field(default=None, max_length=40)
    linkedin_url: str | None = Field(default=None, max_length=300)
    github_url: str | None = Field(default=None, max_length=300)
    career_interests: str | None = Field(default=None, max_length=300)
    target_role_slug: str | None = Field(default=None, max_length=80)

    @field_validator("linkedin_url")
    @classmethod
    def validate_linkedin_url(cls, value: str | None) -> str | None:
        return _clean_social_url(value, "LinkedIn", "linkedin.com")

    @field_validator("github_url")
    @classmethod
    def validate_github_url(cls, value: str | None) -> str | None:
        return _clean_social_url(value, "GitHub", "github.com")

    @field_validator("career_interests")
    @classmethod
    def validate_career_interests(cls, value: str | None) -> str | None:
        return None if value is None else _clean_text(value)

    @field_validator("full_name")
    @classmethod
    def validate_full_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = _clean_text(value)
        if len(cleaned) < 2:
            raise ValueError("Full name must be at least 2 characters.")
        return cleaned


class ProfileOut(BaseModel):
    full_name: str
    email: EmailStr
    headline: str
    bio: str
    university: str
    degree: str
    graduation_year: int | None
    location: str
    phone: str
    linkedin_url: str
    github_url: str
    career_interests: str
    target_role_slug: str | None
    target_role_name: str | None
    is_demo: bool
    created_at: datetime


class CertificateSkillOut(BaseModel):
    id: UUID
    name: str
    category: str
    source: str


class ExtractedFields(BaseModel):
    student_name: str = ""
    title: str = ""
    organization: str = ""
    issue_date: str | None = None
    category: str = "Other"
    description: str = ""
    skills: list[str] = Field(default_factory=list)


class ExtractedDataOut(BaseModel):
    raw_text: str
    extracted_json: ExtractedFields
    ai_status: str
    model_used: str
    error_message: str
    updated_at: datetime

    model_config = ConfigDict(extra="ignore")


class CertificateOut(BaseModel):
    id: UUID
    title: str
    organization: str
    issue_date: date | None
    category: str
    description: str
    file_name: str
    mime_type: str
    file_size: int
    extraction_status: str
    data_source: str
    verification_status: str
    student_confirmed_at: datetime | None
    is_public: bool
    created_at: datetime
    updated_at: datetime
    skills: list[CertificateSkillOut]


class CertificateDetailOut(CertificateOut):
    extracted: ExtractedDataOut | None = None


class CertificateListOut(BaseModel):
    items: list[CertificateOut]
    total: int


class CertificateUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=300)
    organization: str | None = Field(default=None, max_length=200)
    issue_date: date | None = None
    category: Category | None = None
    description: str | None = Field(default=None, max_length=4000)
    skills: list[str] | None = Field(default=None, max_length=25)
    is_public: bool | None = None
    confirm: bool = False

    @field_validator("title", "organization", "description")
    @classmethod
    def strip_text(cls, value: str | None) -> str | None:
        return None if value is None else value.strip()

    @field_validator("skills")
    @classmethod
    def clean_skills(cls, value: list[str] | None) -> list[str] | None:
        if value is None:
            return None
        seen: set[str] = set()
        cleaned: list[str] = []
        for raw in value:
            name = _clean_text(raw)[:60]
            if len(name) < 2:
                continue
            key = name.casefold()
            if key not in seen:
                seen.add(key)
                cleaned.append(name)
        return cleaned[:20]


class ProcessOut(BaseModel):
    certificate_id: UUID
    extraction_status: str
    ai_status: str
    raw_text: str
    extracted: ExtractedFields
    model_used: str
    error_message: str
    manual_required: bool


class SignedUrlOut(BaseModel):
    url: str
    expires_in: int


class VisibilityUpdate(BaseModel):
    is_public: bool


class SkillAddIn(BaseModel):
    name: str = Field(min_length=2, max_length=60)


class SkillCertificateOut(BaseModel):
    id: UUID
    title: str
    organization: str
    issue_date: date | None
    category: str
    source: str


class SkillOut(BaseModel):
    id: UUID
    name: str
    category: str
    description: str
    certificates: list[SkillCertificateOut]


class SkillListOut(BaseModel):
    items: list[SkillOut]
    total: int
    disclaimer: str


class RoleSkillOut(BaseModel):
    id: UUID
    name: str
    category: str


class CareerRoleOut(BaseModel):
    id: UUID
    slug: str
    name: str
    description: str
    icon: str
    required_skills: list[RoleSkillOut]


class CareerAnalyzeIn(BaseModel):
    role_slug: str = Field(min_length=2, max_length=80)


class CareerAnalyzeOut(BaseModel):
    role: CareerRoleOut
    required_count: int
    evidenced_count: int
    coverage: float
    formula: str
    evidenced: list[dict]
    missing: list[dict]
    learning_areas: list[dict]
    supporting_certificates: list[dict]
    recommendations: list[dict]
    generated_at: datetime


class PortfolioUpdate(BaseModel):
    slug: str = Field(min_length=3, max_length=40, pattern=r"^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$")
    headline: str = Field(default="", max_length=160)
    bio: str = Field(default="", max_length=1500)
    is_public: bool = False
    show_about: bool = True
    show_education: bool = True
    show_skills: bool = True
    show_certificates: bool = True
    show_github: bool = True
    show_linkedin: bool = True
    show_timeline: bool = True
    show_location: bool = True
    certificate_ids: list[UUID] = Field(default_factory=list, max_length=100)

    @field_validator("headline", "bio")
    @classmethod
    def strip_fields(cls, value: str) -> str:
        return value.strip()


class ResumeGenerateIn(BaseModel):
    certificate_ids: list[UUID] = Field(min_length=1, max_length=50)
    role_slug: str | None = Field(default=None, max_length=80)


class ResumeAchievement(BaseModel):
    certificate_id: UUID
    title: str
    organization: str
    issue_date: date | None
    bullet: str


class ResumeDocument(BaseModel):
    generated_by: Literal["gemini", "template"]
    summary: str
    achievements: list[ResumeAchievement]
    skills: list[str]


class ResumeOut(ResumeDocument):
    full_name: str
    headline: str
    email: EmailStr
    phone: str
    location: str
    linkedin_url: str
    github_url: str
    role_name: str | None
    role_slug: str | None


class ResumeExportIn(ResumeGenerateIn):
    resume: ResumeDocument | None = None


class PublicCertificateOut(BaseModel):
    id: UUID
    title: str
    organization: str
    issue_date: date | None
    category: str
    description: str
    skills: list[str]
    verification_status: str


class PublicSkillOut(BaseModel):
    name: str
    category: str
    certificate_count: int


class PublicTimelineItemOut(BaseModel):
    title: str
    organization: str
    issue_date: date | None
    category: str


class PublicPortfolioOut(BaseModel):
    slug: str
    full_name: str
    headline: str
    bio: str
    location: str
    university: str
    degree: str
    graduation_year: int | None
    career_interests: str
    github_url: str
    linkedin_url: str
    skills: list[PublicSkillOut]
    certificates: list[PublicCertificateOut]
    timeline: list[PublicTimelineItemOut]
    has_resume: bool
    disclaimer: str
    updated_at: datetime


class MessageOut(BaseModel):
    message: str


class AuditUserRefOut(BaseModel):
    id: UUID
    full_name: str
    email: EmailStr


class AuditLogOut(BaseModel):
    id: UUID
    action: str
    admin: AuditUserRefOut | None
    target_user: AuditUserRefOut | None
    metadata: dict
    created_at: datetime


class AdminUserOut(BaseModel):
    id: UUID
    email: EmailStr
    full_name: str
    role: str
    is_active: bool
    is_demo: bool
    created_at: datetime
    certificate_count: int = 0
    portfolio_slug: str | None = None
    portfolio_public: bool = False


class AdminUsersOut(BaseModel):
    items: list[AdminUserOut]
    total: int
    page: int
    per_page: int
    pages: int


class AdminProfileOut(BaseModel):
    headline: str
    bio: str
    university: str
    degree: str
    graduation_year: int | None
    location: str
    phone: str
    linkedin_url: str
    github_url: str
    career_interests: str
    target_role_name: str | None


class AdminCertificateOut(BaseModel):
    id: UUID
    title: str
    organization: str
    issue_date: date | None
    category: str
    verification_status: str
    is_public: bool
    created_at: datetime


class AdminPortfolioOut(BaseModel):
    slug: str
    headline: str
    bio: str
    is_public: bool
    selected_count: int
    updated_at: datetime


class AdminUserDetailOut(BaseModel):
    user: AdminUserOut
    profile: AdminProfileOut | None
    certificates: list[AdminCertificateOut]
    portfolio: AdminPortfolioOut | None


class AdminRecentUserOut(BaseModel):
    id: UUID
    full_name: str
    email: EmailStr
    is_active: bool
    created_at: datetime


class AdminTrendPointOut(BaseModel):
    date: str
    count: int


class AdminBreakdownOut(BaseModel):
    status: str
    label: str
    count: int


class AdminMetricsOut(BaseModel):
    total_students: int
    active_students: int
    suspended_students: int
    total_certificates: int
    published_portfolios: int
    confirmed_certificates: int
    registrations_trend: list[AdminTrendPointOut]
    verification_breakdown: list[AdminBreakdownOut]
    recent_registrations: list[AdminRecentUserOut]
    recent_activities: list[AuditLogOut]


class AdminActivityOut(BaseModel):
    items: list[AuditLogOut]
    total: int
    page: int
    per_page: int
    pages: int


class SuspendIn(BaseModel):
    reason: str | None = Field(default=None, max_length=200)


class AdminSettingsOut(BaseModel):
    app_name: str
    environment: str
    demo_mode: bool
    storage_backend: str
    ai_configured: bool
    session_ttl_minutes: int
    signed_url_ttl_seconds: int
    database_engine: str
