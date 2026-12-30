import uuid

from sqlalchemy import func, select

from app.database import SessionLocal
from app.models import Recommendation, User
from helpers import register, upload_and_confirm, upload_pdf


def test_empty_workspace_state(client):
    register(client)
    skills = client.get("/api/skills")
    assert skills.status_code == 200
    assert skills.json()["items"] == []
    assert skills.json()["total"] == 0
    assert "not a verified professional proficiency" in skills.json()["disclaimer"]

    dashboard = client.get("/api/dashboard")
    assert dashboard.status_code == 200
    data = dashboard.json()
    assert data["stats"]["total_certificates"] == 0
    assert data["stats"]["skills_count"] == 0
    assert data["recent_certificates"] == []
    assert data["category_distribution"] == []
    assert len(data["timeline"]) == 8
    assert data["career_preview"]["coverage"] == 0.0
    assert len(data["career_preview"]["top_matches"]) == 3


def test_roles_framework_endpoint(client):
    response = client.get("/api/career/roles")
    assert response.status_code == 200
    roles = response.json()
    assert [role["slug"] for role in roles] == [
        "full-stack-developer",
        "frontend-developer",
        "backend-developer",
        "data-analyst",
        "ai-ml-engineer",
        "cybersecurity-analyst",
    ]
    full_stack = roles[0]
    assert len(full_stack["required_skills"]) == 9
    assert full_stack["required_skills"][0]["name"] == "HTML/CSS"
    assert all(skill["category"] for skill in full_stack["required_skills"])


def test_career_gap_analysis_math_and_recommendations(client, fresh_client):
    register(client)
    cert = upload_and_confirm(
        client,
        "Full-Stack Evidence Certificate",
        skills=["HTML/CSS", "JavaScript", "TypeScript", "React", "Node.js", "SQL"],
    )
    user_id = uuid.UUID(client.get("/api/auth/me").json()["id"])

    analysis = client.post("/api/career/analyze", json={"role_slug": "full-stack-developer"})
    assert analysis.status_code == 200, analysis.text
    body = analysis.json()
    assert body["required_count"] == 9
    assert body["evidenced_count"] == 6
    assert body["coverage"] == 66.7
    assert body["formula"] == "6 of 9 required skills evidenced; (6 ÷ 9) × 100 = 66.7%"
    evidenced_names = {item["name"] for item in body["evidenced"]}
    missing_names = {item["name"] for item in body["missing"]}
    assert evidenced_names == {"HTML/CSS", "JavaScript", "TypeScript", "React", "Node.js", "SQL"}
    assert missing_names == {"REST APIs", "Git", "Authentication & Authorization"}
    assert len(body["learning_areas"]) >= 1
    assert body["supporting_certificates"][0]["id"] == cert["id"]
    assert "React" in body["supporting_certificates"][0]["skills"]
    # Supporting certificates list only evidenced required skills, never missing ones.
    assert "REST APIs" not in body["supporting_certificates"][0]["skills"]
    assert len(body["recommendations"]) == 3
    assert {rec["skill"] for rec in body["recommendations"]} == missing_names
    assert all(rec["id"] for rec in body["recommendations"])

    # Analysis sets the target role on the profile.
    profile = client.get("/api/profile").json()
    assert profile["target_role_slug"] == "full-stack-developer"

    with SessionLocal() as db:
        count = db.scalar(
            select(func.count())
            .select_from(Recommendation)
            .where(Recommendation.user_id == user_id)
        )
        assert count == 3

    # Re-running replaces stored recommendations instead of duplicating them.
    again = client.post("/api/career/analyze", json={"role_slug": "full-stack-developer"})
    assert again.status_code == 200
    with SessionLocal() as db:
        count = db.scalar(
            select(func.count())
            .select_from(Recommendation)
            .where(Recommendation.user_id == user_id)
        )
        assert count == 3

    # Add the missing skills through a second confirmed certificate.
    upload_and_confirm(
        client,
        "API and Git Certificate",
        skills=["REST APIs", "Git", "Authentication & Authorization"],
    )
    complete = client.post("/api/career/analyze", json={"role_slug": "full-stack-developer"}).json()
    assert complete["evidenced_count"] == 9
    assert complete["coverage"] == 100.0
    assert complete["missing"] == []
    assert complete["recommendations"] == []
    with SessionLocal() as db:
        count = db.scalar(
            select(func.count())
            .select_from(Recommendation)
            .where(Recommendation.user_id == user_id)
        )
        assert count == 0

    invalid = client.post("/api/career/analyze", json={"role_slug": "wizard"})
    assert invalid.status_code == 404
    assert invalid.json()["detail"]["code"] == "role_not_found"


def test_skills_endpoint_groups_supporting_certificates(client):
    register(client)
    first = upload_and_confirm(client, "React Certificate", skills=["React", "JavaScript"])
    second = upload_and_confirm(client, "JS Deep Dive", skills=["JavaScript", "TypeScript"])

    response = client.get("/api/skills")
    assert response.status_code == 200
    items = response.json()["items"]
    by_name = {item["name"]: item for item in items}
    assert set(by_name) == {"React", "JavaScript", "TypeScript"}
    assert len(by_name["JavaScript"]["certificates"]) == 2
    assert {c["id"] for c in by_name["JavaScript"]["certificates"]} == {first["id"], second["id"]}
    assert by_name["React"]["category"] == "Frontend"
    assert by_name["TypeScript"]["category"] == "Programming"

    search = client.get("/api/skills?q=typescript").json()
    assert [item["name"] for item in search["items"]] == ["TypeScript"]
    assert client.get("/api/skills?q=nomatch").json()["total"] == 0


def test_dashboard_aggregates(client):
    from datetime import date

    register(client)
    today = date.today()
    upload_and_confirm(
        client,
        "Data Workshop",
        skills=["Python", "Data Analysis", "SQL"],
        category="Workshop",
        issue_date=today.isoformat(),
    )
    upload_pdf(
        client,
        title="Pending Internship",
        category="Internship",
        issue_date=today.replace(day=1).isoformat(),
    )

    data = client.get("/api/dashboard").json()
    stats = data["stats"]
    assert stats["total_certificates"] == 2
    assert stats["workshops"] == 1
    assert stats["internships"] == 1
    assert stats["skills_count"] == 3
    assert stats["categories_count"] == 2
    assert stats["confirmed_count"] == 1
    assert stats["needs_review_count"] == 1
    assert [item["title"] for item in data["recent_certificates"]] == ["Pending Internship", "Data Workshop"]
    assert {item["category"] for item in data["category_distribution"]} == {"Workshop", "Internship"}
    assert sum(point["certificates"] for point in data["timeline"]) == 2
    analytic = {item["category"]: item["skills"] for item in data["skill_analytics"]}
    assert analytic == {"Programming": 2, "Data & AI": 1}
    assert {item["name"] for item in data["top_skills"]} == {"Python", "Data Analysis", "SQL"}
    statuses = {item["status"]: item["count"] for item in data["verification_breakdown"]}
    assert statuses == {"student_confirmed": 1, "unverified": 1}
    extractions = {item["status"]: item["count"] for item in data["extraction_breakdown"]}
    assert extractions["pending"] == 2
    preview = data["career_preview"]
    assert preview is not None
    assert preview["coverage"] == round(preview["evidenced_count"] / preview["required_count"] * 100, 1)
    assert data["portfolio"]["selected_count"] == 0
    assert "sample records" in data["disclaimer"]


def test_skill_names_normalize_on_confirm(client):
    register(client)
    cert = upload_and_confirm(
        client,
        "Alias Test",
        skills=["react.js", "vue", "PostgreSQL", "TailwindCSS", "Node JS", "Custom Thing"],
    )
    names = [skill["name"] for skill in cert["skills"]]
    assert names == ["Custom Thing", "Node.js", "React", "SQL", "Tailwind CSS", "Vue.js"]
    custom = next(skill for skill in cert["skills"] if skill["name"] == "Custom Thing")
    assert custom["category"] == "General"


def test_user_cannot_see_other_users_skills_or_dashboard(client, fresh_client):
    register(client)
    upload_and_confirm(client, "Private Cert", skills=["Docker", "Kubernetes"])
    register(fresh_client)
    assert fresh_client.get("/api/skills").json()["total"] == 0
    assert fresh_client.get("/api/dashboard").json()["stats"]["total_certificates"] == 0
    assert fresh_client.post("/api/career/analyze", json={"role_slug": "backend-developer"}).json()["evidenced_count"] == 0
