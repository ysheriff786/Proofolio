from enum import Enum

CERTIFICATE_CATEGORIES = [
    "Workshop",
    "Hackathon",
    "Internship",
    "Seminar",
    "Competition",
    "Online Course",
    "Certification",
    "Other",
]

ALLOWED_UPLOAD_TYPES = {
    ".pdf": "application/pdf",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
}

EXTRACTION_STATUSES = ["pending", "processing", "completed", "manual_required", "failed"]
VERIFICATION_STATUSES = ["unverified", "student_confirmed", "issuer_verified"]
DATA_SOURCES = ["manual", "ai_extracted", "ai_confirmed"]

SKILL_CATEGORIES = [
    "Programming",
    "Frontend",
    "Backend",
    "Data & AI",
    "Cybersecurity",
    "Cloud & DevOps",
    "Professional",
    "General",
]

DISCLAIMER_SKILLS = (
    "Skills are inferred from your certificates and confirmed by you. "
    "They are evidence of learning exposure, not a verified professional proficiency assessment."
)

DISCLAIMER_VERIFICATION = (
    "Proofolio does not independently authenticate certificates. 'Student confirmed' means you reviewed the details; "
    "it is not issuer verification."
)


class Category(str, Enum):
    workshop = "Workshop"
    hackathon = "Hackathon"
    internship = "Internship"
    seminar = "Seminar"
    competition = "Competition"
    online_course = "Online Course"
    certification = "Certification"
    other = "Other"
