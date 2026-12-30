from app.seed_data import (
    ROLE_FRAMEWORK,
    SKILL_CATEGORY,
    SKILL_TAXONOMY,
    infer_category,
    match_skills,
    normalize_skill_name,
    skill_category,
)
from app.services.extraction import (
    clean_filename_title,
    find_date,
    heuristic_extract,
    normalize_date,
    validate_ai_fields,
)
from app.services.slugs import _base_slug
from app.schemas import ExtractedFields


def test_taxonomy_framework_is_internally_consistent():
    all_skills = [name for names in SKILL_TAXONOMY.values() for name in names]
    assert len(all_skills) == len(set(all_skills))
    assert set(SKILL_CATEGORY) == set(all_skills)
    assert len(ROLE_FRAMEWORK) == 6
    slugs = [role["slug"] for role in ROLE_FRAMEWORK]
    assert len(set(slugs)) == 6
    for role in ROLE_FRAMEWORK:
        assert 8 <= len(role["skills"]) <= 10
        assert len(set(role["skills"])) == len(role["skills"])
        for skill in role["skills"]:
            assert skill in SKILL_CATEGORY, f"{skill} in {role['slug']} is not in the taxonomy"


def test_normalize_skill_name_resolves_aliases():
    assert normalize_skill_name("react.js") == "React"
    assert normalize_skill_name("  MACHINE   learning ") == "Machine Learning"
    assert normalize_skill_name("REST API") == "REST APIs"
    assert normalize_skill_name("Python") == "Python"
    assert normalize_skill_name("  Custom   Skill  ") == "Custom Skill"
    assert normalize_skill_name("") == ""
    assert normalize_skill_name("a" * 100) == "a" * 60


def test_match_skills_uses_boundaries_and_deduplicates():
    found = match_skills("Built a page with HTML and CSS, JavaScript, React.js and Node JS.")
    assert found == ["HTML/CSS", "JavaScript", "React", "Node.js"]
    assert match_skills("Used PostgreSQL and Microsoft Excel for reporting.") == ["SQL", "Excel"]
    assert match_skills("Strong communication skills, teamwork and public speaking.") == [
        "Communication",
        "Teamwork",
        "Public Speaking",
    ]
    # "ml" inside "html" must not trigger Machine Learning.
    assert match_skills("Wrote semantic HTML.") == ["HTML/CSS"]
    assert match_skills("") == []
    assert len(match_skills("Python JavaScript TypeScript Java SQL Bash React Vue.js Docker AWS Azure", limit=4)) == 4


def test_skill_category_helper():
    assert skill_category("react.js") == "Frontend"
    assert skill_category("SQL") == "Programming"
    assert skill_category("Something Custom") == "General"


def test_infer_category_priority():
    assert infer_category("Summer Internship Certificate") == "Internship"
    assert infer_category("Smart India Hackathon Winner") == "Hackathon"
    assert infer_category("Machine Learning Workshop") == "Workshop"
    assert infer_category("Cyber Security Awareness Seminar") == "Seminar"
    assert infer_category("Design Competition Finalist") == "Competition"
    assert infer_category("React Course on Coursera") == "Online Course"
    assert infer_category("AWS Certified Cloud Practitioner") == "Certification"
    assert infer_category("Participation Letter") == "Other"
    assert infer_category("") == "Other"


def test_normalize_and_find_dates():
    assert normalize_date("2026-03-14") == "2026-03-14"
    assert normalize_date("March 14, 2026") == "2026-03-14"
    assert normalize_date("Mar 14 2026") == "2026-03-14"
    assert normalize_date("14 March 2026") == "2026-03-14"
    assert normalize_date("14th March, 2026") == "2026-03-14"
    assert normalize_date("March 2026") == "2026-03-01"
    assert normalize_date("14/03/2026") == "2026-03-14"
    assert normalize_date("03/14/2026") == "2026-03-14"
    assert normalize_date("2026-02-30") is None
    assert normalize_date("31/02/2026") is None
    assert normalize_date("not a date") is None
    assert normalize_date("") is None
    assert normalize_date(None) is None

    assert find_date("Reference 2026-07-04 issued") == "2026-07-04"
    assert find_date("No date here") is None
    assert find_date("", "Awarded January 5, 2025") == "2025-01-05"


def test_clean_filename_title():
    assert clean_filename_title("Certificate_React_Workshop.pdf") == "React Workshop"
    assert clean_filename_title("certificate.pdf") == ""
    assert clean_filename_title("IMG_1234.png") == "IMG 1234"
    assert clean_filename_title("scan-final.jpg") == ""
    assert clean_filename_title("certificate final.pdf") == ""
    assert clean_filename_title("aws-cloud-essentials-final.pdf") == "aws cloud essentials"
    assert clean_filename_title("final certificate - data workshop.pdf") == "data workshop"


def test_heuristic_extract_from_text_and_filename():
    fields = heuristic_extract(
        "Certificate of Completion\nIssued by Coursera\nPresented to Test Student\nMarch 14, 2026\n"
        "Skills: React, TypeScript, Node.js and HTML and CSS",
        "meta-frontend-certificate.pdf",
        owner_name="Test Student",
    )
    assert fields.title == "meta frontend certificate"
    assert fields.organization == "Coursera"
    assert fields.issue_date == "2026-03-14"
    assert fields.category == "Online Course"
    assert fields.student_name == "Test Student"
    assert fields.description
    assert {"React", "TypeScript", "Node.js", "HTML/CSS"}.issubset(set(fields.skills))

    minimal = heuristic_extract("", "Certificate_React_Workshop.pdf")
    assert minimal.title == "React Workshop"
    assert minimal.organization == ""
    assert minimal.issue_date is None
    assert minimal.category == "Workshop"
    assert minimal.skills == ["React"]
    assert minimal.student_name == ""

    other_owner = heuristic_extract("Presented to Someone Else", "certificate.pdf", owner_name="Test Student")
    assert other_owner.student_name == ""

    org_line = heuristic_extract("Issued by Acme Learning Institute\nAwarded for Python and SQL.", "scan.pdf")
    assert org_line.organization == "Acme Learning Institute"
    assert set(org_line.skills) == {"Python", "SQL"}

    assert heuristic_extract("", "certificate.pdf").title == ""


def test_validate_ai_fields_clamps_and_falls_back():
    fallback = ExtractedFields(
        title="Fallback Title",
        organization="Fallback Org",
        issue_date="2026-01-01",
        category="Workshop",
        description="Fallback description",
        skills=["Python"],
    )
    payload = {
        "title": "  AI   Title  ",
        "organization": "",
        "issue_date": "2026-13-40",
        "category": "made up",
        "description": "d" * 900,
        "skills": ["react.js", "React", "x", "", 42, None, "Node.js", "Python", "SQL", "Git", "Docker", "AWS", "Excel"],
        "extra_field": "ignored",
    }
    result = validate_ai_fields(payload, fallback)
    assert result.title == "AI Title"
    assert result.organization == "Fallback Org"
    assert result.issue_date == "2026-01-01"
    assert result.category == "Workshop"
    assert len(result.description) == 500
    # Non-strings and values without letters are dropped; duplicates and aliases collapse.
    assert result.skills == ["React", "Node.js", "Python", "SQL", "Git", "Docker", "AWS", "Excel"]

    empty_skills = validate_ai_fields({"skills": "not-a-list", "category": "Seminar"}, fallback)
    assert empty_skills.skills == ["Python"]
    assert empty_skills.category == "Seminar"

    other = validate_ai_fields({"category": "Other", "issue_date": "2025-12-31"}, fallback)
    assert other.category == "Workshop"
    assert other.issue_date == "2025-12-31"
    assert other.title == "Fallback Title"


def test_base_slug_variants():
    assert _base_slug("Aisha Rahman") == "aisha-rahman"
    assert _base_slug("  José  Ñúñez!! ") == "jose-nunez"
    assert _base_slug("") == "student-portfolio"
    assert _base_slug("A" * 80) == "a" * 28
    assert _base_slug("--Hello---World--") == "hello-world"
