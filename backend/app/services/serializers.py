"""Small ORM-to-dict helpers shared by API routers."""
from __future__ import annotations

from ..models import CareerRole, Certificate, Portfolio, StudentProfile, User


def certificate_to_dict(cert: Certificate, include_extracted: bool = False) -> dict:
    skills = [
        {
            "id": link.skill.id,
            "name": link.skill.name,
            "category": link.skill.category,
            "source": link.source,
        }
        for link in cert.skill_links
    ]
    skills.sort(key=lambda s: s["name"].casefold())
    data = {
        "id": cert.id,
        "title": cert.title,
        "organization": cert.organization,
        "issue_date": cert.issue_date,
        "category": cert.category,
        "description": cert.description,
        "file_name": cert.file_name,
        "mime_type": cert.mime_type,
        "file_size": cert.file_size,
        "extraction_status": cert.extraction_status,
        "data_source": cert.data_source,
        "verification_status": cert.verification_status,
        "student_confirmed_at": cert.student_confirmed_at,
        "is_public": cert.is_public,
        "created_at": cert.created_at,
        "updated_at": cert.updated_at,
        "skills": skills,
    }
    if include_extracted:
        extracted = cert.extracted_data
        data["extracted"] = (
            {
                "raw_text": extracted.raw_text,
                "extracted_json": extracted.extracted_json or {},
                "ai_status": extracted.ai_status,
                "model_used": extracted.model_used,
                "error_message": extracted.error_message,
                "updated_at": extracted.updated_at,
            }
            if extracted
            else None
        )
    return data


def profile_to_dict(user: User, profile: StudentProfile | None) -> dict:
    role = profile.target_role if profile and profile.target_role_id else None
    return {
        "full_name": user.full_name,
        "email": user.email,
        "headline": profile.headline if profile else "",
        "bio": profile.bio if profile else "",
        "university": profile.university if profile else "",
        "degree": profile.degree if profile else "",
        "graduation_year": profile.graduation_year if profile else None,
        "location": profile.location if profile else "",
        "phone": profile.phone if profile else "",
        "linkedin_url": profile.linkedin_url if profile else "",
        "github_url": profile.github_url if profile else "",
        "career_interests": profile.career_interests if profile else "",
        "target_role_slug": role.slug if role else None,
        "target_role_name": role.name if role else None,
        "is_demo": user.is_demo,
        "created_at": user.created_at,
    }


def role_to_dict(role: CareerRole) -> dict:
    links = sorted(role.role_skills, key=lambda link: link.sort_order)
    return {
        "id": role.id,
        "slug": role.slug,
        "name": role.name,
        "description": role.description,
        "icon": role.icon,
        "required_skills": [
            {"id": link.skill.id, "name": link.skill.name, "category": link.skill.category}
            for link in links
            if link.required
        ],
    }


def portfolio_to_dict(portfolio: Portfolio) -> dict:
    links = sorted(portfolio.certificates, key=lambda link: link.sort_order)
    return {
        "id": portfolio.id,
        "slug": portfolio.slug,
        "headline": portfolio.headline,
        "bio": portfolio.bio,
        "is_public": portfolio.is_public,
        "show_about": portfolio.show_about,
        "show_education": portfolio.show_education,
        "show_skills": portfolio.show_skills,
        "show_certificates": portfolio.show_certificates,
        "show_github": portfolio.show_github,
        "show_linkedin": portfolio.show_linkedin,
        "show_timeline": portfolio.show_timeline,
        "show_location": portfolio.show_location,
        "updated_at": portfolio.updated_at,
        "certificates": [certificate_to_dict(link.certificate) for link in links],
    }
