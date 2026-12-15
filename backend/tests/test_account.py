"""Settings → Account routes: profile, password, other sessions, export, delete."""

from fastapi.testclient import TestClient

from tests.conftest import TestingSessionLocal, app, client, models
from tests.test_auth_and_mastery import _attempt, _problem
from app.routers.auth import reset_rate_limit

PW = "longenough1"


def _account(email):
    reset_rate_limit()
    c = TestClient(app)
    r = c.post("/auth/register", json={"email": email, "password": PW})
    assert r.status_code == 201, r.text
    return c, r.json()["id"]


def _second_browser(email, password=PW):
    c = TestClient(app)
    assert c.post("/auth/login", json={"email": email, "password": password}).status_code == 200
    return c


def test_account_routes_need_sign_in():
    c = TestClient(app)
    assert c.get("/account/sessions").status_code == 401
    assert c.get("/account/export").status_code == 401
    assert c.patch("/account/profile", json={"display_name": "x"}).status_code == 401
    assert c.request("DELETE", "/account", json={"password": PW}).status_code == 401


def test_profile_name_is_trimmed_and_can_be_cleared():
    c, _ = _account("profile@example.com")
    r = c.patch("/account/profile", json={"display_name": "  Swampi  "})
    assert r.status_code == 200 and r.json()["display_name"] == "Swampi"
    assert c.get("/auth/me").json()["display_name"] == "Swampi"
    assert c.patch("/account/profile", json={"display_name": "   "}).json()["display_name"] is None
    assert c.patch("/account/profile", json={"display_name": "x" * 81}).status_code == 422


def test_sign_out_other_browsers_keeps_this_one():
    c, _ = _account("sessions@example.com")
    other = _second_browser("sessions@example.com")
    assert c.get("/account/sessions").json() == {"others": 1}
    assert c.post("/account/sessions/sign-out-others").json() == {"others": 0}
    assert other.get("/auth/me").status_code == 401
    assert c.get("/auth/me").status_code == 200
    assert c.get("/account/sessions").json() == {"others": 0}


def test_change_password_checks_the_old_one_and_signs_out_others():
    c, _ = _account("pw@example.com")
    other = _second_browser("pw@example.com")
    bad = c.post("/account/password", json={"current_password": "wrong-one", "new_password": "brand-new-pass"})
    assert bad.status_code == 403
    assert c.post("/account/password", json={"current_password": PW, "new_password": "short"}).status_code == 422
    assert c.post("/account/password", json={"current_password": PW, "new_password": "brand-new-pass"}).status_code == 204
    assert c.get("/auth/me").status_code == 200
    assert other.get("/auth/me").status_code == 401
    reset_rate_limit()
    assert TestClient(app).post("/auth/login", json={"email": "pw@example.com", "password": PW}).status_code == 401
    _second_browser("pw@example.com", "brand-new-pass")
    reset_rate_limit()


def test_export_holds_only_my_rows():
    c, _ = _account("export@example.com")
    pid = _problem("Export Problem")
    aid = _attempt(c, pid, tier=3)
    _attempt(client, pid, tier=4)  # another account's attempt on the same problem
    r = c.get("/account/export")
    assert r.status_code == 200
    assert "attachment" in r.headers["content-disposition"]
    body = r.json()
    assert body["format"] == "ascent-log-export" and body["account"]["email"] == "export@example.com"
    assert [a["id"] for a in body["attempts"]] == [aid]
    assert "user_id" not in body["attempts"][0] and body["attempts"][0]["tier_reached"] == 3
    assert [p["title"] for p in body["problems"]] == ["Export Problem"]
    assert body["redos"] and all(rd["attempt_id"] == aid for rd in body["redos"])
    for key in ("images", "practice_days", "mastery_map_progress", "toolbox_attempts"):
        assert isinstance(body[key], list)


def test_delete_account_needs_the_password_and_removes_its_rows():
    c, uid = _account("delete@example.com")
    pid = _problem("Delete Problem")
    aid = _attempt(c, pid, tier=3)
    other = _second_browser("delete@example.com")
    assert c.request("DELETE", "/account", json={"password": "wrong-one"}).status_code == 403
    assert c.get("/auth/me").status_code == 200
    r = c.request("DELETE", "/account", json={"password": PW})
    assert r.status_code == 204
    assert c.get("/auth/me").status_code == 401
    assert other.get("/auth/me").status_code == 401
    db = TestingSessionLocal()
    try:
        assert db.get(models.User, uid) is None
        assert db.query(models.Attempt).filter(models.Attempt.user_id == uid).count() == 0
        assert db.query(models.RedoSchedule).filter(models.RedoSchedule.attempt_id == aid).count() == 0
        assert db.query(models.UserSession).filter(models.UserSession.user_id == uid).count() == 0
        assert db.get(models.Problem, pid) is not None  # the shared catalog stays
    finally:
        db.close()
    reset_rate_limit()
    assert TestClient(app).post("/auth/login", json={"email": "delete@example.com", "password": PW}).status_code == 401
    reset_rate_limit()
