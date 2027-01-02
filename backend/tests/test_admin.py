import importlib.util
import uuid
from pathlib import Path

from sqlalchemy import func, select

from app.database import SessionLocal
from app.models import AuditLog, User
from app.security import hash_password
from helpers import register, upload_pdf

PASSWORD = "AdminPass123!"


def make_admin(name: str = "Portal Admin") -> tuple[str, str]:
    email = f"admin-{uuid.uuid4().hex[:10]}@example.com"
    with SessionLocal() as db:
        admin = User(
            email=email,
            password_hash=hash_password(PASSWORD),
            full_name=name,
            role="admin",
            is_active=True,
        )
        db.add(admin)
        db.commit()
        return str(admin.id), email


def admin_login(client, email: str) -> dict:
    response = client.post("/api/admin/auth/login", json={"email": email, "password": PASSWORD})
    assert response.status_code == 200, response.text
    return response.json()


def test_registration_always_creates_active_student(client):
    user, _ = register(client, "Role Check Student")
    assert user["role"] == "student"
    assert user["is_active"] is True
    assert "password_hash" not in user


def test_admin_endpoints_require_admin(client, fresh_client):
    _, student_email = register(client)
    for path in [
        "/api/admin/metrics",
        "/api/admin/users",
        "/api/admin/activity",
        "/api/admin/settings",
        "/api/admin/auth/me",
    ]:
        assert fresh_client.get(path).status_code == 401, path
        assert client.get(path).status_code == 403, path
        assert client.get(path).json()["detail"]["code"] == "admin_required", path

    # Student credentials cannot be used on the admin login endpoint.
    denied = fresh_client.post(
        "/api/admin/auth/login", json={"email": student_email, "password": "StrongPass123!"}
    )
    assert denied.status_code == 403
    assert denied.json()["detail"]["code"] == "admin_required"

    wrong = fresh_client.post(
        "/api/admin/auth/login", json={"email": student_email, "password": "WrongPass123!"}
    )
    assert wrong.status_code == 401


def test_admin_login_me_logout(client, fresh_client):
    _, email = make_admin("Ada Admin")
    wrong = fresh_client.post("/api/admin/auth/login", json={"email": email, "password": "Nope12345!"})
    assert wrong.status_code == 401

    logged_in = admin_login(fresh_client, email.upper())
    assert logged_in["role"] == "admin"
    assert "password" not in logged_in
    assert fresh_client.cookies.get("proofolio_session")

    me = fresh_client.get("/api/admin/auth/me")
    assert me.status_code == 200
    assert me.json()["email"] == email
    assert fresh_client.get("/api/auth/me").json()["role"] == "admin"

    assert fresh_client.post("/api/admin/auth/logout").status_code == 204
    assert fresh_client.get("/api/admin/auth/me").status_code == 401


def test_admin_users_listing_search_filter_and_pagination(client, fresh_client):
    _, email = make_admin("Listing Admin")
    admin_login(fresh_client, email)
    for index in range(3):
        register(client, f"Zeta Listing {index}")

    registered = fresh_client.get("/api/admin/users", params={"q": "Zeta Listing"}).json()
    assert registered["total"] == 3
    assert all("password_hash" not in item for item in registered["items"])

    paged = fresh_client.get(
        "/api/admin/users", params={"q": "Zeta Listing", "per_page": 2, "page": 1}
    ).json()
    assert paged["total"] == 3 and paged["pages"] == 2 and len(paged["items"]) == 2
    second = fresh_client.get(
        "/api/admin/users", params={"q": "Zeta Listing", "per_page": 2, "page": 2}
    ).json()
    assert len(second["items"]) == 1
    ids = {item["id"] for item in paged["items"]} | {item["id"] for item in second["items"]}
    assert len(ids) == 3

    by_email = fresh_client.get(
        "/api/admin/users", params={"q": registered["items"][0]["email"]}
    ).json()
    assert by_email["total"] == 1

    ordered = fresh_client.get(
        "/api/admin/users", params={"q": "Zeta Listing", "sort": "name_asc", "per_page": 50}
    ).json()["items"]
    names = [item["full_name"] for item in ordered]
    assert names == sorted(names, key=str.lower)

    assert (
        fresh_client.get("/api/admin/users", params={"q": "Zeta Listing", "status": "suspended"}).json()[
            "total"
        ]
        == 0
    )
    assert (
        fresh_client.get("/api/admin/users", params={"q": "Zeta Listing", "status": "active"}).json()[
            "total"
        ]
        == 3
    )

    bad_date = fresh_client.get("/api/admin/users", params={"date_from": "not-a-date"})
    assert bad_date.status_code == 400
    assert bad_date.json()["detail"]["code"] == "invalid_date"


def test_suspend_reactivate_audit_log_and_guards(client, fresh_client):
    _, admin_email = make_admin("Main Admin")
    admin_login(fresh_client, admin_email)
    admin_id = fresh_client.get("/api/admin/auth/me").json()["id"]
    second_id, _ = make_admin("Second Admin")

    # Target student has an active session before suspension.
    student, student_email = register(client, "Suspend Target")
    assert client.get("/api/auth/me").status_code == 200

    self_suspend = fresh_client.post(f"/api/admin/users/{admin_id}/suspend", json={"reason": "test"})
    assert self_suspend.status_code == 400
    assert self_suspend.json()["detail"]["code"] == "cannot_suspend_self"

    other_admin = fresh_client.post(f"/api/admin/users/{second_id}/suspend", json={"reason": "test"})
    assert other_admin.status_code == 400
    assert other_admin.json()["detail"]["code"] == "cannot_suspend_admin"

    detail = fresh_client.get(f"/api/admin/users/{student['id']}")
    assert detail.status_code == 200
    assert detail.json()["user"]["is_active"] is True
    assert "password_hash" not in detail.text

    suspended = fresh_client.post(
        f"/api/admin/users/{student['id']}/suspend", json={"reason": "Repeated policy violations"}
    )
    assert suspended.status_code == 200
    assert suspended.json()["is_active"] is False

    again = fresh_client.post(f"/api/admin/users/{student['id']}/suspend", json={})
    assert again.status_code == 409

    # Existing cookie is rejected immediately, and login is blocked.
    blocked = client.get("/api/auth/me")
    assert blocked.status_code == 403
    assert blocked.json()["detail"]["code"] == "account_suspended"
    assert client.get("/api/portfolio").status_code == 403
    relogin = client.post("/api/auth/login", json={"email": student_email, "password": "StrongPass123!"})
    assert relogin.status_code == 403

    with SessionLocal() as db:
        logs = db.scalars(
            select(AuditLog).where(
                AuditLog.target_user_id == uuid.UUID(student["id"]),
                AuditLog.action == "user.suspended",
            )
        ).all()
        assert len(logs) == 1
        assert str(logs[0].admin_id) == admin_id
        assert logs[0].meta == {"reason": "Repeated policy violations"}
        assert "password" not in str(logs[0].meta).lower()

    activity = fresh_client.get("/api/admin/activity", params={"action": "user.suspended"}).json()
    assert any(item["target_user"]["id"] == student["id"] for item in activity["items"])
    assert all(item["action"] == "user.suspended" for item in activity["items"])

    filtered = fresh_client.get(
        "/api/admin/users", params={"q": "Suspend Target", "status": "suspended"}
    ).json()
    assert filtered["total"] == 1 and filtered["items"][0]["id"] == student["id"]

    reactivated = fresh_client.post(f"/api/admin/users/{student['id']}/reactivate")
    assert reactivated.status_code == 200
    assert reactivated.json()["is_active"] is True

    assert client.get("/api/auth/me").status_code == 200
    activity = fresh_client.get("/api/admin/activity", params={"action": "user.reactivated"}).json()
    assert activity["items"][0]["target_user"]["id"] == student["id"]

    missing = fresh_client.post(f"/api/admin/users/{uuid.uuid4()}/suspend", json={})
    assert missing.status_code == 404


def test_public_portfolio_hidden_for_suspended_user(client, fresh_client):
    _, admin_email = make_admin("Portfolio Admin")
    admin_login(fresh_client, admin_email)
    student, _ = register(client, "Public Suspended")
    saved = client.put(
        "/api/portfolio",
        json={
            "slug": f"suspended-{uuid.uuid4().hex[:8]}",
            "headline": "Hello",
            "bio": "Bio",
            "is_public": True,
            "certificate_ids": [],
        },
    )
    assert saved.status_code == 200, saved.text
    slug = saved.json()["slug"]
    assert fresh_client.get(f"/api/portfolio/public/{slug}").status_code == 200
    assert fresh_client.post(f"/api/admin/users/{student['id']}/suspend", json={}).status_code == 200
    assert fresh_client.get(f"/api/portfolio/public/{slug}").status_code == 404


def test_admin_metrics_are_real_counts(client, fresh_client):
    _, admin_email = make_admin("Metrics Admin")
    admin_login(fresh_client, admin_email)
    before = fresh_client.get("/api/admin/metrics").json()
    for key in [
        "total_students",
        "active_students",
        "suspended_students",
        "total_certificates",
        "published_portfolios",
        "confirmed_certificates",
        "registrations_trend",
        "verification_breakdown",
        "recent_registrations",
        "recent_activities",
    ]:
        assert key in before
    assert len(before["registrations_trend"]) == 14
    assert before["total_students"] == before["active_students"] + before["suspended_students"]

    register(client, "Metrics Student")
    pdf = upload_pdf(client, title="Metrics Certificate")
    assert pdf.status_code == 201
    after = fresh_client.get("/api/admin/metrics").json()
    assert after["total_students"] == before["total_students"] + 1
    assert after["active_students"] == before["active_students"] + 1
    assert after["total_certificates"] == before["total_certificates"] + 1
    assert after["registrations_trend"][-1]["count"] >= 1
    assert any(item["full_name"] == "Metrics Student" for item in after["recent_registrations"])


def test_admin_settings_are_safe_read_only(fresh_client):
    _, admin_email = make_admin("Settings Admin")
    admin_login(fresh_client, admin_email)
    settings = fresh_client.get("/api/admin/settings")
    assert settings.status_code == 200
    body = settings.json()
    assert body["app_name"]
    assert body["environment"]
    assert body["storage_backend"] == "local"
    assert body["ai_configured"] is False
    assert "jwt" not in settings.text.lower()
    assert "key" not in settings.text.lower()
    assert fresh_client.post("/api/admin/settings", json={}).status_code == 405


def test_create_admin_script_one_time_and_no_duplicates(client):
    script_path = Path(__file__).resolve().parent.parent / "scripts" / "create_admin.py"
    spec = importlib.util.spec_from_file_location("create_admin_script", script_path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)

    email = f"bootstrap-{uuid.uuid4().hex[:8]}@example.com"
    assert module.main(["--email", email, "--name", "Bootstrap Admin", "--password", "BootstrapPass1!"]) == 0
    with SessionLocal() as db:
        created = db.scalar(select(User).where(User.email == email))
        assert created is not None and created.role == "admin" and created.is_active is True
        assert created.password_hash != "BootstrapPass1!"

    # Running again does not create a duplicate admin.
    assert module.main(["--email", email, "--name", "Duplicate", "--password", "AnotherPass1!"]) == 0
    with SessionLocal() as db:
        count = db.scalar(select(func.count()).select_from(User).where(func.lower(User.email) == email))
        assert count == 1

    # An existing student email is never silently promoted.
    _, student_email = register(client, "Existing Student")
    assert module.main(["--email", student_email, "--password", "AnotherPass1!"]) == 1
    with SessionLocal() as db:
        still = db.scalar(select(User).where(User.email == student_email))
        assert still.role == "student"

    assert module.main(["--email", "invalid", "--password", "AnotherPass1!"]) == 1
    assert module.main(["--email", f"short-{uuid.uuid4().hex[:6]}@example.com", "--password", "short"]) == 1
