"""Regression tests for production-readiness security, integrity, and performance fixes."""
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import IntegrityError

from app.core import config
from app.routers import auth as auth_router
from app.routers import motivation as motivation_router
from app.services import source_fetch
from app.toolbox.runner import validate_submission
from tests.conftest import TestingSessionLocal, app, client, models

PNG_BYTES = b"\x89PNG\r\n\x1a\n" + b"0" * 32


def test_toolbox_validator_blocks_frame_and_format_escapes():
    escapes = [
        'def g(): yield\nx = g(); next(x)\nf = x.gi_frame.f_back.f_back.f_builtins["__import__"]',
        "try:\n    1/0\nexcept Exception as e:\n    f = e.__traceback__.tb_frame.f_builtins",
        '"{0.__class__}".format(1)',
        '"{a}".format_map({"a": 1})',
        "async def c(): pass\nc().cr_frame",
    ]
    for code in escapes:
        assert validate_submission(code) is not None, f"Should reject: {code}"


def test_toolbox_disabled_by_flag(monkeypatch):
    monkeypatch.setattr(config, "ENABLE_TOOLBOX", False)
    assert client.get("/toolbox/topics").status_code == 404
    assert client.post("/toolbox/topics/binary-search/run", json={"code": "x = 1"}).status_code == 404
    anon = TestClient(app)
    assert anon.get("/toolbox/topics").status_code == 401


def test_raw_problem_create_is_admin_only():
    auth_router.reset_rate_limit()
    user = TestClient(app)
    r = user.post("/auth/register", json={"email": "nonadmin_fix@example.com", "password": "longenough1"})
    assert r.status_code == 201, r.text
    assert user.post("/problems/", json={"title": "Sneaky", "difficulty": "Easy"}).status_code == 403
    auth_router.reset_rate_limit()


def test_images_private_cache_and_magic_bytes():
    ok = client.post(
        "/images/",
        content=PNG_BYTES,
        headers={"Content-Type": "image/png", "X-Filename": "ok.png"},
    )
    assert ok.status_code == 201, ok.text
    img_id = ok.json()["id"]
    fetched = client.get(f"/images/{img_id}")
    assert fetched.status_code == 200
    assert fetched.headers["cache-control"].startswith("private")

    bad = client.post(
        "/images/",
        content=b"<html>not a png</html>",
        headers={"Content-Type": "image/png", "X-Filename": "fake.png"},
    )
    assert bad.status_code == 415


def test_pagination_bounds_enforced():
    assert client.get("/problems/?limit=500").status_code == 422
    assert client.get("/problems/?skip=-1").status_code == 422
    assert client.get("/problems/?search=" + "a" * 200).status_code == 422
    assert client.get("/quotes/?limit=0").status_code == 422
    assert client.get("/quotes/?skip=-5").status_code == 422


def test_attempts_summary_endpoint():
    p = client.post("/problems/", json={"title": "Summary Check Problem", "difficulty": "Easy"})
    assert p.status_code == 201, p.text
    pid = p.json()["id"]
    a1 = client.post("/attempts/", json={"problem_id": pid, "mode": "all", "tier_reached": 3, "outcome": "solved"})
    assert a1.status_code == 201, a1.text

    summaries = {s["problem_id"]: s for s in client.get("/attempts/summary").json()}
    assert pid in summaries
    assert summaries[pid]["attempts"] == 1
    assert summaries[pid]["best_tier"] == 3


def test_shared_group_membership_unique_index():
    db = TestingSessionLocal()
    try:
        g = db.query(models.Group).filter(models.Group.slug == "neetcode-150").first()
        prob = models.Problem(title="Unique Membership Test", difficulty="Easy", patterns=[])
        db.add(prob)
        db.flush()
        db.add(models.GroupMembership(group_id=g.id, problem_id=prob.id, user_id=None))
        db.commit()
        db.add(models.GroupMembership(group_id=g.id, problem_id=prob.id, user_id=None))
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()
    finally:
        db.close()


def test_rate_limit_ignores_spoofed_xff_by_default(monkeypatch):
    auth_router.reset_rate_limit()
    monkeypatch.setattr(auth_router, "TRUST_PROXY_HOPS", 0)
    monkeypatch.setattr(auth_router, "TRUSTED_PROXY_IPS", set())
    c = TestClient(app)
    codes = [
        c.post(
            "/auth/login",
            json={"email": "nobody@example.com", "password": "wrong"},
            headers={"X-Forwarded-For": f"10.0.0.{i}"},
        ).status_code
        for i in range(11)
    ]
    assert codes[:10] == [401] * 10 and codes[10] == 429
    auth_router.reset_rate_limit()


def test_source_fetch_rejects_redirects():
    handler = source_fetch._NoRedirectHandler()
    with pytest.raises(source_fetch.SourceFetchError) as exc:
        handler.redirect_request(None, None, 302, "Found", {}, "http://169.254.169.254/")
    assert exc.value.status == 502


def test_motivation_does_not_cache_failure_fallback():
    motivation_router._cache.clear()
    with patch("sqlalchemy.orm.query.Query.count", side_effect=RuntimeError("db blip")):
        r = client.get("/motivation/today")
        assert r.status_code == 200
        assert motivation_router._cache == {}
