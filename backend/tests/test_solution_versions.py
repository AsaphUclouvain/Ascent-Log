"""Redos start from the latest saved solution; every attempt keeps its own version."""
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from app.main import app
from app.routers.auth import reset_rate_limit
from tests.conftest import TestingSessionLocal, client, models


def _problem(title):
    db = TestingSessionLocal()
    try:
        p = models.Problem(title=title, leetcode_slug=title.lower().replace(" ", "-"), difficulty="Easy")
        db.add(p)
        db.commit()
        return p.id
    finally:
        db.close()


def _post(pid, days_ago, **fields):
    when = (datetime.now(timezone.utc) - timedelta(days=days_ago)).isoformat()
    r = client.post("/attempts/", json={
        "problem_id": pid, "mode": "all", "tier_reached": 3, "outcome": "solved",
        "attempted_at": when, **fields,
    })
    assert r.status_code == 201, r.text
    return r.json()


def _latest(pid):
    r = client.get(f"/attempts/latest-solution?problem_id={pid}")
    assert r.status_code == 200, r.text
    return r.json()


def test_no_attempt_means_no_version():
    assert _latest(_problem("Versions None")) is None


def test_latest_version_is_the_newest_attempt_with_a_solution():
    pid = _problem("Versions Latest")
    first = _post(pid, 30, optimized_approach_notes="v1 idea", code_submission="x = 1")
    second = _post(pid, 20, optimized_approach_notes="v2 idea", code_submission="x = 2",
                   based_on_attempt_id=first["id"])
    _post(pid, 10)  # logged with nothing typed: not a version to start from

    got = _latest(pid)
    assert got["attempt_id"] == second["id"]
    assert got["number"] == 2  # counted over all attempts, like the review selector
    assert got["optimized_approach_notes"] == "v2 idea"
    assert got["code_submission"] == "x = 2"
    assert got["code_links"] == []


def test_each_attempt_keeps_its_own_version():
    pid = _problem("Versions Kept")
    first = _post(pid, 30, optimized_approach_notes="old", code_submission="a")
    second = _post(pid, 20, optimized_approach_notes="new", code_submission="b",
                   based_on_attempt_id=first["id"])
    assert client.get(f"/attempts/{first['id']}").json()["optimized_approach_notes"] == "old"
    got = client.get(f"/attempts/{second['id']}").json()
    assert got["optimized_approach_notes"] == "new"
    assert got["based_on_attempt_id"] == first["id"]


def test_starting_version_must_be_an_attempt_on_the_same_problem():
    pid = _problem("Versions Base A")
    other = _problem("Versions Base B")
    elsewhere = _post(other, 30, code_submission="y")
    a = _post(pid, 20, code_submission="z", based_on_attempt_id=elsewhere["id"])
    assert a["based_on_attempt_id"] is None
    b = _post(pid, 10, code_submission="z", based_on_attempt_id=999_999)
    assert b["based_on_attempt_id"] is None


def test_links_come_with_the_version():
    pid = _problem("Versions Links")
    notes, code = "Use a set.", "seen = set()"
    link = {"start": 0, "end": len(notes), "quote": notes, "lines": [1]}
    _post(pid, 30, optimized_approach_notes=notes, code_submission=code, code_links=[link])
    assert _latest(pid)["code_links"] == [{**link, "ranges": []}]


def test_deleting_the_starting_version_keeps_the_later_one():
    pid = _problem("Versions Delete")
    first = _post(pid, 30, code_submission="a")
    second = _post(pid, 20, code_submission="b", based_on_attempt_id=first["id"])
    assert client.delete(f"/attempts/{first['id']}").status_code == 204
    got = client.get(f"/attempts/{second['id']}").json()
    assert got["code_submission"] == "b"
    assert got["based_on_attempt_id"] is None


def test_versions_are_private():
    pid = _problem("Versions Private")
    _post(pid, 30, code_submission="mine")
    reset_rate_limit()
    other = TestClient(app)
    r = other.post("/auth/register", json={"email": "versions-other@example.com", "password": "longenough1"})
    assert r.status_code == 201, r.text
    got = other.get(f"/attempts/latest-solution?problem_id={pid}")
    assert got.status_code == 200
    assert got.json() is None
    reset_rate_limit()


def test_create_problem_endpoint_accepts_its_own_schema():
    # ProblemCreate inherits the read-only attempts_count; it must not reach the model.
    r = client.post("/problems/", json={"title": "Versions Create", "difficulty": "Easy"})
    assert r.status_code == 201, r.text
