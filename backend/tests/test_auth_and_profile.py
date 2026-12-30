import uuid

from helpers import register


def test_register_sets_cookie_and_never_returns_password_hash(client):
    user, email = register(client, "Ada Lovelace")
    assert user["email"] == email
    assert user["full_name"] == "Ada Lovelace"
    assert user["is_demo"] is False
    assert "password" not in user
    assert client.cookies.get("proofolio_session")

    me = client.get("/api/auth/me")
    assert me.status_code == 200
    assert me.json()["id"] == user["id"]


def test_duplicate_email_is_case_insensitive(client):
    _, email = register(client)
    response = client.post(
        "/api/auth/register",
        json={"full_name": "Another Person", "email": email.upper(), "password": "StrongPass123!"},
    )
    assert response.status_code == 409
    assert response.json()["detail"]["code"] == "email_in_use"


def test_validation_errors_use_structured_detail(client):
    response = client.post(
        "/api/auth/register",
        json={"full_name": "A", "email": "not-an-email", "password": "short"},
    )
    assert response.status_code == 422
    detail = response.json()["detail"]
    assert detail["code"] == "validation_error"
    assert isinstance(detail["message"], str)


def test_login_logout_and_protected_routes(client, fresh_client):
    user, email = register(client, "Grace Hopper")
    assert fresh_client.get("/api/auth/me").status_code == 401

    wrong = fresh_client.post("/api/auth/login", json={"email": email, "password": "WrongPass123!"})
    assert wrong.status_code == 401
    assert wrong.json()["detail"]["code"] == "invalid_credentials"

    good = fresh_client.post("/api/auth/login", json={"email": email.upper(), "password": "StrongPass123!"})
    assert good.status_code == 200
    assert good.json()["id"] == user["id"]
    assert fresh_client.get("/api/auth/me").status_code == 200

    out = fresh_client.post("/api/auth/logout")
    assert out.status_code == 204
    after = fresh_client.get("/api/auth/me")
    assert after.status_code == 401
    assert after.json()["detail"]["code"] == "not_authenticated"


def test_change_password(client, fresh_client):
    _, email = register(client)
    wrong = client.post(
        "/api/auth/change-password",
        json={"current_password": "NotMyPassword1!", "new_password": "BrandNewPass456!"},
    )
    assert wrong.status_code == 400
    assert wrong.json()["detail"]["code"] == "invalid_current_password"

    same = client.post(
        "/api/auth/change-password",
        json={"current_password": "StrongPass123!", "new_password": "StrongPass123!"},
    )
    assert same.status_code == 400
    assert same.json()["detail"]["code"] == "password_unchanged"

    changed = client.post(
        "/api/auth/change-password",
        json={"current_password": "StrongPass123!", "new_password": "BrandNewPass456!"},
    )
    assert changed.status_code == 200

    assert fresh_client.post("/api/auth/login", json={"email": email, "password": "StrongPass123!"}).status_code == 401
    assert fresh_client.post("/api/auth/login", json={"email": email, "password": "BrandNewPass456!"}).status_code == 200


def test_profile_defaults_update_and_validation(client):
    register(client, "Katherine Johnson")
    default = client.get("/api/profile")
    assert default.status_code == 200
    assert default.json()["full_name"] == "Katherine Johnson"
    assert default.json()["target_role_slug"] is None

    updated = client.put(
        "/api/profile",
        json={
            "headline": "Aspiring data analyst",
            "university": "Example University",
            "degree": "B.Sc. Statistics",
            "graduation_year": 2027,
            "location": "Lagos, Nigeria",
            "linkedin_url": "https://www.linkedin.com/in/example",
            "target_role_slug": "data-analyst",
        },
    )
    assert updated.status_code == 200, updated.text
    body = updated.json()
    assert body["headline"] == "Aspiring data analyst"
    assert body["target_role_name"] == "Data Analyst"
    assert body["graduation_year"] == 2027

    bad_role = client.put("/api/profile", json={"target_role_slug": "astronaut"})
    assert bad_role.status_code == 400
    assert bad_role.json()["detail"]["code"] == "invalid_role"

    bad_url = client.put("/api/profile", json={"github_url": "javascript:alert(1)"})
    assert bad_url.status_code == 422

    cleared = client.put("/api/profile", json={"target_role_slug": "", "headline": None})
    assert cleared.status_code == 200
    assert cleared.json()["target_role_slug"] is None


def test_unauthenticated_requests_are_rejected(fresh_client):
    for method, path in [
        ("get", "/api/dashboard"),
        ("get", "/api/certificates"),
        ("get", "/api/skills"),
        ("get", "/api/portfolio"),
        ("get", "/api/profile"),
    ]:
        response = getattr(fresh_client, method)(path)
        assert response.status_code == 401, path


def test_bearer_token_authentication(client, fresh_client):
    _, email = register(client)
    assert fresh_client.post("/api/auth/login", json={"email": email, "password": "StrongPass123!"}).status_code == 200
    token = fresh_client.cookies.get("proofolio_session")
    fresh_client.cookies.clear()
    assert fresh_client.get("/api/auth/me").status_code == 401
    me = fresh_client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    forged = fresh_client.get("/api/auth/me", headers={"Authorization": "Bearer not.a.token"})
    assert forged.status_code == 401
    assert uuid.UUID(me.json()["id"])
