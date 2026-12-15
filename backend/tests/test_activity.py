"""GET /stats/activity: attempts per day in the user's own time zone (services/activity.py)."""

from datetime import date, datetime, timezone

from fastapi.testclient import TestClient

from app.main import app
from app.services.activity import AttemptFact, resolve_zone, summarize
from tests.conftest import TestingSessionLocal, client, models


def _clear():
    db = TestingSessionLocal()
    try:
        db.query(models.RedoSchedule).delete()
        db.query(models.Attempt).delete()
        db.query(models.GroupMembership).delete()
        db.query(models.Problem).delete()
        db.commit()
    finally:
        db.close()


def _problem(title, difficulty):
    db = TestingSessionLocal()
    try:
        p = models.Problem(title=title, leetcode_slug=title.lower().replace(" ", "-"), difficulty=difficulty, patterns=[])
        db.add(p)
        db.commit()
        return p.id
    finally:
        db.close()


def _attempt(pid, at, tier=0, outcome="solved"):
    db = TestingSessionLocal()
    try:
        db.add(models.Attempt(problem_id=pid, mode="all", tier_reached=tier, outcome=outcome, attempted_at=at))
        db.commit()
    finally:
        db.close()


def _utc(*args):
    return datetime(*args, tzinfo=timezone.utc)


def test_activity_counts_days_in_the_users_time_zone():
    _clear()
    easy = _problem("Two Sum Activity", "Easy")
    hard = _problem("Median Activity", "Hard")
    # 23:30 UTC on Dec 1 is 00:30 on Dec 2 in Brussels.
    _attempt(easy, _utc(2026, 12, 1, 23, 30), tier=0)
    _attempt(easy, _utc(2026, 12, 2, 10, 0), tier=1)
    _attempt(hard, _utc(2026, 12, 5, 9, 0), tier=4)
    _attempt(hard, _utc(2026, 12, 6, 9, 0), tier=2, outcome="unresolved")
    _attempt(hard, _utc(2026, 11, 20, 9, 0))  # outside the range

    r = client.get("/stats/activity?start=2026-12-01&end=2026-12-31&tz=Europe/Brussels")
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["tz"] == "Europe/Brussels"
    assert body["days"] == [
        {"day": "2026-12-02", "attempts": 2, "solved": 2},
        {"day": "2026-12-05", "attempts": 1, "solved": 1},
        {"day": "2026-12-06", "attempts": 1, "solved": 0},
    ]
    assert body["total_attempts"] == 4
    assert body["active_days"] == 3
    assert body["solved_attempts"] == 3
    assert body["problems_solved"] == 2
    assert body["solved_by_difficulty"] == {"Easy": 1, "Medium": 0, "Hard": 1}
    assert body["tiers"] == [1, 1, 0, 0, 1]
    assert body["unresolved"] == 1
    assert body["first_day"] == "2026-11-20"

    # In UTC the first attempt stays on Dec 1.
    utc = client.get("/stats/activity?start=2026-12-01&end=2026-12-31").json()
    assert utc["tz"] == "UTC"
    assert utc["days"][0] == {"day": "2026-12-01", "attempts": 1, "solved": 1}


def test_activity_is_per_user():
    _clear()
    pid = _problem("Mine Activity", "Medium")
    _attempt(pid, _utc(2026, 12, 3, 12, 0))
    other = TestClient(app)
    other.post("/auth/register", json={"email": "activity-other@example.com", "password": "Another-pass-123"})
    body = other.get("/stats/activity?start=2026-12-01&end=2026-12-31").json()
    assert body["total_attempts"] == 0
    assert body["days"] == []
    assert body["first_day"] is None


def test_activity_rejects_bad_ranges():
    assert client.get("/stats/activity?start=2026-12-10&end=2026-12-01").status_code == 422
    assert client.get("/stats/activity?start=2025-01-01&end=2026-12-31").status_code == 422


def test_unknown_time_zone_falls_back_to_utc():
    assert resolve_zone("Not/AZone").key == "UTC"
    assert resolve_zone(None).key == "UTC"


def test_summary_counts_a_problem_once_and_skips_out_of_range():
    zone = resolve_zone("UTC")
    facts = [
        AttemptFact(_utc(2026, 3, 1, 8), 1, "solved", 3, "Medium"),
        AttemptFact(_utc(2026, 3, 9, 8), 1, "solved", 0, "Medium"),
        AttemptFact(_utc(2026, 3, 9, 9), 2, "gave_up", 4, None),
        AttemptFact(_utc(2026, 4, 1, 8), 3, "solved", 0, "Easy"),
    ]
    s = summarize(facts, date(2026, 3, 1), date(2026, 3, 31), zone)
    assert s.total_attempts == 3
    assert s.problems_solved == 1
    assert s.solved_by_difficulty == {"Easy": 0, "Medium": 1, "Hard": 0}
    assert s.tiers == [1, 0, 0, 1, 0]
    assert s.unresolved == 1
    assert [d["day"] for d in s.days] == [date(2026, 3, 1), date(2026, 3, 9)]


def _member(pid, slug, user_id=None):
    db = TestingSessionLocal()
    try:
        g = db.query(models.Group).filter(models.Group.slug == slug).first()
        if g is None:
            g = models.Group(slug=slug, name=slug)
            db.add(g)
            db.flush()
        db.add(models.GroupMembership(problem_id=pid, group_id=g.id, user_id=user_id))
        db.commit()
    finally:
        db.close()


def test_solved_bars_count_against_the_users_catalogue():
    """One easy solve no longer fills the Easy bar: the bar is solved out of
    the easy problems the user can work through (D81). Another user's manual
    entry isn't in this user's catalogue."""
    _clear()
    me = client.get("/auth/me").json()["id"]
    easy = [_problem(f"Catalogue easy {i}", "Easy") for i in range(4)]
    medium = _problem("Catalogue medium", "Medium")
    for pid in easy[:3] + [medium]:
        _member(pid, "neetcode-150")
    _member(easy[3], "manual-entries", user_id=me)          # my own entry counts
    theirs = _problem("Someone else's easy", "Easy")
    db = TestingSessionLocal()
    try:
        other = models.User(email="catalogue-other@example.com", password_hash="x")
        db.add(other)
        db.commit()
        other_id = other.id
    finally:
        db.close()
    _member(theirs, "manual-entries", user_id=other_id)
    stray = _problem("Not in any group", "Hard")
    _attempt(easy[0], _utc(2026, 12, 2, 10, 0))
    _attempt(stray, _utc(2026, 12, 3, 10, 0))

    body = client.get("/stats/activity?start=2026-12-01&end=2026-12-31").json()
    assert body["solved_by_difficulty"] == {"Easy": 1, "Medium": 0, "Hard": 1}
    # Hard: the solved problem outside every group still counts, so solved <= total.
    assert body["total_by_difficulty"] == {"Easy": 4, "Medium": 1, "Hard": 1}
