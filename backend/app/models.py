import uuid
from datetime import date, datetime, timezone

from sqlalchemy import (
    JSON,
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    Uuid,
    true,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def new_uuid() -> uuid.UUID:
    return uuid.uuid4()


class User(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_uuid)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    role: Mapped[str] = mapped_column(
        String(20), default="student", server_default="student", index=True, nullable=False
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean, default=True, server_default=true(), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    profile: Mapped["StudentProfile | None"] = relationship(
        back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    certificates: Mapped[list["Certificate"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    portfolio: Mapped["Portfolio | None"] = relationship(
        back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    recommendations: Mapped[list["Recommendation"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )


class CareerRole(Base):
    __tablename__ = "career_roles"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_uuid)
    slug: Mapped[str] = mapped_column(String(80), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    icon: Mapped[str] = mapped_column(String(40), default="briefcase", nullable=False)

    role_skills: Mapped[list["RoleSkill"]] = relationship(
        back_populates="role", cascade="all, delete-orphan"
    )


class Skill(Base):
    __tablename__ = "skills"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_uuid)
    name: Mapped[str] = mapped_column(String(80), unique=True, index=True, nullable=False)
    category: Mapped[str] = mapped_column(String(40), default="General", nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)

    certificate_links: Mapped[list["CertificateSkill"]] = relationship(
        back_populates="skill", cascade="all, delete-orphan"
    )
    role_links: Mapped[list["RoleSkill"]] = relationship(
        back_populates="skill", cascade="all, delete-orphan"
    )


class RoleSkill(Base):
    __tablename__ = "role_skills"
    role_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("career_roles.id", ondelete="CASCADE"), primary_key=True
    )
    skill_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("skills.id", ondelete="CASCADE"), primary_key=True
    )
    required: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    role: Mapped["CareerRole"] = relationship(back_populates="role_skills")
    skill: Mapped["Skill"] = relationship(back_populates="role_links")


class StudentProfile(Base):
    __tablename__ = "student_profiles"

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    headline: Mapped[str] = mapped_column(String(140), default="", nullable=False)
    bio: Mapped[str] = mapped_column(Text, default="", nullable=False)
    university: Mapped[str] = mapped_column(String(160), default="", nullable=False)
    degree: Mapped[str] = mapped_column(String(160), default="", nullable=False)
    graduation_year: Mapped[int | None] = mapped_column(Integer, nullable=True)
    location: Mapped[str] = mapped_column(String(120), default="", nullable=False)
    phone: Mapped[str] = mapped_column(String(40), default="", nullable=False)
    linkedin_url: Mapped[str] = mapped_column(String(300), default="", nullable=False)
    github_url: Mapped[str] = mapped_column(String(300), default="", nullable=False)
    career_interests: Mapped[str] = mapped_column(String(300), default="", server_default="", nullable=False)
    target_role_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("career_roles.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    user: Mapped["User"] = relationship(back_populates="profile")
    target_role: Mapped["CareerRole | None"] = relationship()


class Certificate(Base):
    __tablename__ = "certificates"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    title: Mapped[str] = mapped_column(String(300), default="", nullable=False)
    organization: Mapped[str] = mapped_column(String(200), default="", nullable=False)
    issue_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    category: Mapped[str] = mapped_column(String(40), default="Other", nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)

    file_name: Mapped[str] = mapped_column(String(300), nullable=False)
    storage_key: Mapped[str] = mapped_column(String(400), unique=True, nullable=False)
    mime_type: Mapped[str] = mapped_column(String(80), nullable=False)
    file_size: Mapped[int] = mapped_column(Integer, nullable=False)
    file_hash: Mapped[str] = mapped_column(String(64), index=True, nullable=False)

    extraction_status: Mapped[str] = mapped_column(String(30), default="pending", nullable=False)
    data_source: Mapped[str] = mapped_column(String(30), default="manual", nullable=False)
    verification_status: Mapped[str] = mapped_column(String(30), default="unverified", nullable=False)
    student_confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    is_public: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    user: Mapped["User"] = relationship(back_populates="certificates")
    extracted_data: Mapped["ExtractedCertificateData | None"] = relationship(
        back_populates="certificate", uselist=False, cascade="all, delete-orphan"
    )
    skill_links: Mapped[list["CertificateSkill"]] = relationship(
        back_populates="certificate", cascade="all, delete-orphan"
    )
    portfolio_links: Mapped[list["PortfolioCertificate"]] = relationship(
        back_populates="certificate", cascade="all, delete-orphan"
    )


class ExtractedCertificateData(Base):
    __tablename__ = "extracted_certificate_data"

    certificate_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("certificates.id", ondelete="CASCADE"), primary_key=True
    )
    raw_text: Mapped[str] = mapped_column(Text, default="", nullable=False)
    extracted_json: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    ai_status: Mapped[str] = mapped_column(String(30), default="manual_fallback", nullable=False)
    model_used: Mapped[str] = mapped_column(String(80), default="", nullable=False)
    error_message: Mapped[str] = mapped_column(Text, default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    certificate: Mapped["Certificate"] = relationship(back_populates="extracted_data")


class CertificateSkill(Base):
    __tablename__ = "certificate_skills"
    certificate_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("certificates.id", ondelete="CASCADE"), primary_key=True
    )
    skill_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("skills.id", ondelete="CASCADE"), primary_key=True
    )
    source: Mapped[str] = mapped_column(String(20), default="student", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    certificate: Mapped["Certificate"] = relationship(back_populates="skill_links")
    skill: Mapped["Skill"] = relationship(back_populates="certificate_links")


class Portfolio(Base):
    __tablename__ = "portfolios"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    slug: Mapped[str] = mapped_column(String(60), unique=True, index=True, nullable=False)
    headline: Mapped[str] = mapped_column(String(160), default="", nullable=False)
    bio: Mapped[str] = mapped_column(Text, default="", nullable=False)
    is_public: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    show_about: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true(), nullable=False)
    show_education: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true(), nullable=False)
    show_skills: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true(), nullable=False)
    show_certificates: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true(), nullable=False)
    show_github: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true(), nullable=False)
    show_linkedin: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true(), nullable=False)
    show_timeline: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true(), nullable=False)
    show_location: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true(), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    user: Mapped["User"] = relationship(back_populates="portfolio")
    certificates: Mapped[list["PortfolioCertificate"]] = relationship(
        back_populates="portfolio", cascade="all, delete-orphan"
    )


class PortfolioCertificate(Base):
    __tablename__ = "portfolio_certificates"
    portfolio_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("portfolios.id", ondelete="CASCADE"), primary_key=True
    )
    certificate_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("certificates.id", ondelete="CASCADE"), primary_key=True
    )
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    portfolio: Mapped["Portfolio"] = relationship(back_populates="certificates")
    certificate: Mapped["Certificate"] = relationship(back_populates="portfolio_links")


class Recommendation(Base):
    __tablename__ = "recommendations"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    role_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("career_roles.id", ondelete="SET NULL"), nullable=True
    )
    category: Mapped[str] = mapped_column(String(40), default="skill_gap", nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    body: Mapped[str] = mapped_column(Text, default="", nullable=False)
    priority: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    user: Mapped["User"] = relationship(back_populates="recommendations")
    role: Mapped["CareerRole | None"] = relationship()


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_uuid)
    admin_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL"), index=True, nullable=True
    )
    action: Mapped[str] = mapped_column(String(80), index=True, nullable=False)
    target_user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL"), index=True, nullable=True
    )
    # Non-sensitive context only (never passwords, tokens, or private certificate data).
    meta: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, index=True, nullable=False
    )

    admin: Mapped["User | None"] = relationship(foreign_keys=[admin_id])
    target_user: Mapped["User | None"] = relationship(foreign_keys=[target_user_id])

