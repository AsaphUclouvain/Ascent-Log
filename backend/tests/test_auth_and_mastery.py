from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

from fastapi.testclient import TestClient

from tests.conftest import TEST_EMAIL, TEST_PASSWORD, TestingSessionLocal, app, client, models
from app.routers.auth import reset_rate_limit
from app.services.mastery import compute_mastery


def _problem(title):
    db = TestingSessionLocal()
    try:
        p = models.Problem(
            title=title,
            leetcode_url=f"https://leetcode.com/problems/{title.lower().replace(' ', '-')}/",
            leetcode_slug=title.lower().replace(" ", "-"),
            difficulty="Easy",
            patterns=["Array"],
        )
        db.add(p)
        db.commit()
        return p.id
    finally:
        db.close()


def _attempt(c, pid, tier, outcome="solved", days_ago=0):
    when = (datetime.now(timezone.utc) - timedelta(days=days_ago)).isoformat()
    r = c.post("/attempts/", json={
        "problem_id": pid, "mode": "neetcode_learning", "tier_reached": tier,
        "outcome": outcome, "attempted_at": when, "confidence_before": 3,
    })
    assert r.status_code == 201, r.text
    return r.json()["id"]


def _active_redos(c, pid):
    return [r for r in c.get("/redo-queue/?include_completed=true").json()
            if r["problem_id"] == pid and r["status"] in ("active", "snoozed", None)]


# --- auth -----------------------------------------------------------------

def test_register_login_logout_me():
    reset_rate_limit()
    c = TestClient(app)
    assert c.get("/auth/me").status_code == 401
    r = c.post("/auth/register", json={"email": "  New.User@Example.com ", "password": "longenough1"})
    assert r.status_code == 201, r.text
    assert r.json()["email"] == "new.user@example.com"
    assert "ascent_session" in r.cookies
    assert c.get("/auth/me").json()["email"] == "new.user@example.com"
    assert c.post("/auth/logout").status_code == 204
    assert c.get("/auth/me").status_code == 401
    assert c.post("/auth/login", json={"email": "new.user@example.com", "password": "wrong-pass"}).status_code == 401
    assert c.post("/auth/login", json={"email": "NEW.user@example.com", "password": "longenough1"}).status_code == 200
    assert c.get("/auth/me").status_code == 200


def test_register_validation_and_duplicates():
    reset_rate_limit()
    c = TestClient(app)
    assert c.post("/auth/register", json={"email": "bad", "password": "longenough1"}).status_code == 422
    assert c.post("/auth/register", json={"email": "a@b.co", "password": "short"}).status_code == 422
    assert c.post("/auth/register", json={"email": TEST_EMAIL, "password": "longenough1"}).status_code == 409


def test_password_is_not_stored_in_plain_text():
    db = TestingSessionLocal()
    try:
        u = db.query(models.User).filter(models.User.email == TEST_EMAIL).one()
        assert TEST_PASSWORD not in u.password_hash and u.password_hash.startswith("scrypt$")
    finally:
        db.close()


def test_rate_limit_blocks_brute_force():
    reset_rate_limit()
    c = TestClient(app)
    codes = [c.post("/auth/login", json={"email": "x@y.com", "password": "nope"}).status_code for _ in range(11)]
    assert codes[:10] == [401] * 10 and codes[10] == 429
    reset_rate_limit()


def test_progress_requires_login():
    c = TestClient(app)
    for path in ("/attempts/", "/redo-queue/", "/stats/patterns", "/toolbox/topics", "/attempts/mastery"):
        assert c.get(path).status_code == 401, path


def test_progress_is_scoped_per_user():
    reset_rate_limit()
    pid = _problem("Scoped Problem")
    mine = _attempt(client, pid, tier=3)
    other = TestClient(app)
    assert other.post("/auth/register", json={"email": "other@example.com", "password": "longenough1"}).status_code == 201
    assert other.get("/attempts/").json() == []
    assert other.get("/redo-queue/?include_completed=true").json() == []
    assert other.get(f"/attempts/{mine}").status_code == 404
    assert other.delete(f"/attempts/{mine}").status_code == 404
    redo_id = _active_redos(client, pid)[0]["id"]
    assert other.post(f"/redo-queue/{redo_id}/complete").status_code == 404
    # Shared catalog edits are admin-only.
    assert other.delete(f"/problems/{pid}").status_code == 403
    reset_rate_limit()


# --- mastery (redo stopping point) ------------------------------------------

def _a(i, outcome, tier):
    return SimpleNamespace(id=i, outcome=outcome, tier_reached=tier, attempted_at=datetime(2026, 1, i + 1))


def test_mastery_rules():
    assert compute_mastery([]).mastered is False
    # Clean first try needs one confirming clean redo.
    m = compute_mastery([_a(1, "solved", 0)])
    assert (m.required, m.done, m.mastered) == (1, 0, False)
    assert compute_mastery([_a(1, "solved", 0), _a(2, "solved", 1)]).mastered
    # Watched the video (T3): three clean redos.
    hist = [_a(1, "solved", 3), _a(2, "solved", 0), _a(3, "solved", 1)]
    m = compute_mastery(hist)
    assert (m.required, m.done, m.remaining, m.mastered) == (3, 2, 1, False)
    assert compute_mastery(hist + [_a(4, "solved", 0)]).mastered
    # A redo that needed a hint (T2) restarts the count at 2.
    m = compute_mastery(hist + [_a(4, "solved", 2)])
    assert (m.required, m.done) == (2, 0)
    # Unsolved needs three.
    assert compute_mastery([_a(1, "gave_up", 4)]).required == 3


def test_mastered_problem_stops_scheduling_redos():
    pid = _problem("Mastery Flow")
    _attempt(client, pid, tier=3, days_ago=30)  # watched the video
    assert len(_active_redos(client, pid)) >= 1
    _attempt(client, pid, tier=0, days_ago=20)
    _attempt(client, pid, tier=1, days_ago=10)
    m = client.get(f"/attempts/mastery?problem_id={pid}").json()[0]
    assert (m["required"], m["done"], m["mastered"]) == (3, 2, False)
    queue_item = _active_redos(client, pid)[0]
    assert queue_item["mastery_required"] == 3 and queue_item["mastery_done"] == 2
    _attempt(client, pid, tier=0, days_ago=0)
    m = client.get(f"/attempts/mastery?problem_id={pid}").json()[0]
    assert m["mastered"] is True and m["remaining"] == 0
    assert _active_redos(client, pid) == []


# --- redo spacing: Tier 3-4 follow-up and clean streak ---------------------

def test_clean_streak_counts_trailing_clean_solves():
    from app.services.mastery import clean_streak
    assert clean_streak([]) == 0
    assert clean_streak([_a(1, "solved", 4)]) == 0
    assert clean_streak([_a(1, "solved", 4), _a(2, "solved", 0), _a(3, "solved", 1)]) == 2
    assert clean_streak([_a(1, "solved", 0), _a(2, "solved", 2), _a(3, "solved", 0)]) == 1
    assert clean_streak([_a(1, "solved", 0), _a(2, "unresolved", 1)]) == 0


def test_clean_streak_spaces_redos_further():
    from datetime import date
    from app.routers.attempts import compute_redo_dates
    base = date(2026, 1, 1)
    d = lambda n: base + timedelta(days=n)
    assert compute_redo_dates(0, base, clean_streak=1) == [d(14)]
    assert compute_redo_dates(0, base, clean_streak=2) == [d(28)]
    assert compute_redo_dates(1, base, clean_streak=3) == [d(42)]
    assert compute_redo_dates(0, base, clean_streak=4) == [d(56)]
    assert compute_redo_dates(0, base, clean_streak=9) == [d(56)]          # multiplier stops at 4
    assert compute_redo_dates(0, base, confidence_before=5, clean_streak=3) == [d(60)]  # 63 capped at 60
    assert compute_redo_dates(0, base, confidence_before=1, clean_streak=2) == [d(14)]  # low confidence still shorter
    # Not clean: streak has no effect
    assert compute_redo_dates(2, base, clean_streak=3) == [d(7)]
    assert compute_redo_dates(0, base, outcome="unresolved", clean_streak=3) == [d(7)]


def _pending(c, pid):
    return sorted(_active_redos(c, pid), key=lambda r: r["due_date"])


def test_ten_day_follow_up_survives_the_three_day_redo():
    today = datetime.now(timezone.utc).date()
    pid = _problem("Follow Up Survives")
    first = _attempt(client, pid, tier=4, days_ago=3)       # redos due today and in 7 days
    _attempt(client, pid, tier=1, days_ago=0)               # the 3-day redo, done clean
    pending = _pending(client, pid)
    assert [(r["attempt_id"], r["due_date"]) for r in pending] == [(first, (today + timedelta(days=7)).isoformat())]


def test_follow_up_logged_then_streak_spaces_next_redo():
    today = datetime.now(timezone.utc).date()
    pid = _problem("Streak After Follow Up")
    _attempt(client, pid, tier=3, days_ago=10)              # redos at -7 and today
    _attempt(client, pid, tier=0, days_ago=7)               # 3-day redo clean: today's follow-up kept
    assert [r["due_date"] for r in _pending(client, pid)] == [today.isoformat()]
    _attempt(client, pid, tier=0, days_ago=0)               # follow-up clean, streak 2 -> 28 days
    pending = _pending(client, pid)
    assert [r["due_date"] for r in pending] == [(today + timedelta(days=28)).isoformat()]
    assert pending[0]["mastery_required"] == 3 and pending[0]["mastery_done"] == 2


def test_struggling_on_the_three_day_redo_adds_an_earlier_one():
    today = datetime.now(timezone.utc).date()
    pid = _problem("Struggle On Redo")
    first = _attempt(client, pid, tier=4, days_ago=3)       # redos due today and in 7 days
    second = _attempt(client, pid, tier=4, outcome="unresolved", days_ago=0)  # wants +2 and +7
    pending = _pending(client, pid)
    assert [(r["attempt_id"], r["due_date"]) for r in pending] == [
        (second, (today + timedelta(days=2)).isoformat()),
        (first, (today + timedelta(days=7)).isoformat()),
    ]


def test_missed_follow_up_is_replaced_not_kept():
    today = datetime.now(timezone.utc).date()
    pid = _problem("Missed Follow Up")
    _attempt(client, pid, tier=4, days_ago=15)              # redos at -12 and -5, both missed
    _attempt(client, pid, tier=0, days_ago=0)
    pending = _pending(client, pid)
    assert [(r["tier_at_creation"], r["due_date"]) for r in pending] == [(0, (today + timedelta(days=14)).isoformat())]
