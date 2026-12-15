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


def _due(d):
    return SimpleNamespace(due_date=d)


def test_mastery_weight_formula():
    from app.services.mastery import next_weight
    # new = old + r * (1 - old/100)
    assert next_weight(0, "solved", 4) == 10                   # full solution first: 10
    assert abs(next_weight(10, "solved", 0) - 64) < 1e-9       # then unaided: 10 + 60*0.9
    assert next_weight(0, "solved", 0) == 60                   # unaided first: 60
    assert abs(next_weight(60, "solved", 0) - 84) < 1e-9       # unaided again: 60 + 60*0.4
    assert next_weight(0, "solved", 1) == 45                   # pattern only
    assert next_weight(0, "solved", 2) == 30                   # one hint
    assert next_weight(0, "solved", 3) == 15                   # approach video
    assert next_weight(0, "gave_up", 4) == 0                   # not solved: no step
    # Never reaches 100, even with the biggest bonus.
    w = 0.0
    for _ in range(8):
        w = next_weight(w, "solved", 0, days_late=30)
    assert 99 < w < 100


def test_mastery_threshold_two_unaided_solves():
    assert compute_mastery([]).mastered is False
    m = compute_mastery([_a(1, "solved", 0)])
    assert (round(m.weight, 1), m.mastered) == (60.0, False)
    m = compute_mastery([_a(1, "solved", 0), _a(2, "solved", 0)])
    assert (round(m.weight, 1), m.mastered, m.just_mastered) == (84.0, True, True)
    # Full solution first, then two unaided solves: 10 -> 64 -> 85.6.
    m = compute_mastery([_a(1, "solved", 4), _a(2, "solved", 0), _a(3, "solved", 0)])
    assert (round(m.weight, 1), m.mastered) == (85.6, True)
    # Pattern only, pattern only, one hint: 45 -> 69.75 -> 78.8, just short.
    m = compute_mastery([_a(1, "solved", 1), _a(2, "solved", 1), _a(3, "solved", 2)])
    assert m.mastered is False and round(m.weight, 1) == 78.8
    # One more hint solve crosses the line: a hint solve can trigger mastery.
    m = compute_mastery([_a(1, "solved", 1), _a(2, "solved", 1), _a(3, "solved", 2), _a(4, "solved", 2)])
    assert m.mastered is True and m.just_mastered is True


def test_video_and_full_solution_never_trigger_mastery():
    # Video after video: the weight passes 80, but the latest attempt needed help.
    rows = [_a(i, "solved", 3) for i in range(1, 12)]
    m = compute_mastery(rows)
    assert m.weight >= 80 and m.mastered is False
    rows = [_a(i, "solved", 4) for i in range(1, 20)]
    m = compute_mastery(rows)
    assert m.weight >= 80 and m.mastered is False
    # The next good solve masters it at once.
    m = compute_mastery(rows + [_a(30, "solved", 2)])
    assert m.mastered is True and m.just_mastered is True
    # Mastered, then needing the video: the weight stays high (84 -> 86.4) but
    # the latest attempt needed help, so it is no longer mastered.
    m = compute_mastery([_a(1, "solved", 0), _a(2, "solved", 0), _a(3, "solved", 3)])
    assert m.mastered is False and round(m.weight, 1) == 86.4


def test_approved_traces_and_relapse_keeps_progress():
    r = lambda m: round(m.weight, 1)
    F, U = (lambda i: _a(i, "solved", 4)), (lambda i: _a(i, "solved", 0))
    # Full, full, unaided, unaided: 10, 19, 67.6, 87.04 (mastered).
    assert r(compute_mastery([F(1)])) == 10.0
    assert r(compute_mastery([F(1), F(2)])) == 19.0
    assert r(compute_mastery([F(1), F(2), U(3)])) == 67.6
    m = compute_mastery([F(1), F(2), U(3), U(4)])
    assert abs(m.weight - 87.04) < 1e-9 and m.mastered and m.just_mastered
    # Full, full, unaided, full: 70.8, not mastered. A relapse adds its small
    # step: progress is kept, not reset.
    m = compute_mastery([F(1), F(2), U(3), F(4)])
    assert abs(m.weight - 70.84) < 1e-9 and m.mastered is False
    # Gave up after a solve: no step, weight kept.
    m = compute_mastery([U(1), _a(2, "gave_up", 4)])
    assert (r(m), m.mastered) == (60.0, False)
    # One clean solve after the relapse masters it: 60, 64, 85.6.
    m = compute_mastery([U(1), F(2), U(3)])
    assert m.mastered and r(m) == 85.6


def test_one_late_solve_after_full_solution_does_not_master():
    from app.services.mastery import next_weight
    assert round(next_weight(10, "solved", 0, days_late=60), 1) == 74.8


def test_gap_bonus_only_for_good_solves_after_the_due_date():
    from datetime import date
    first = _a(1, "solved", 1)                                   # Jan 2, weight 45
    first.redo_schedules = [_due(date(2026, 1, 3))]              # redo due Jan 3
    on_time = SimpleNamespace(id=2, outcome="solved", tier_reached=0, attempted_at=datetime(2026, 1, 3))
    late = SimpleNamespace(id=2, outcome="solved", tier_reached=0, attempted_at=datetime(2026, 1, 8))   # 5 days late
    very_late = SimpleNamespace(id=2, outcome="solved", tier_reached=0, attempted_at=datetime(2026, 3, 1))
    w_on = compute_mastery([first, on_time]).weight
    w_late = compute_mastery([first, late]).weight
    w_very = compute_mastery([first, very_late]).weight
    assert abs(w_on - (45 + 60 * 0.55)) < 1e-9                  # 78: not mastered
    assert abs(w_late - (45 + 60 * 1.15 * 0.55)) < 1e-9         # 82.95: mastered
    assert abs(w_very - (45 + 60 * 1.2 * 0.55)) < 1e-9          # bonus capped at 1.2
    # Waiting does not help a weak outcome.
    weak_late = SimpleNamespace(id=2, outcome="solved", tier_reached=4, attempted_at=datetime(2026, 3, 1))
    weak_on = SimpleNamespace(id=2, outcome="solved", tier_reached=4, attempted_at=datetime(2026, 1, 3))
    assert compute_mastery([first, weak_late]).weight == compute_mastery([first, weak_on]).weight


def test_mastered_problem_stops_scheduling_redos():
    pid = _problem("Mastery Flow")
    _attempt(client, pid, tier=3, days_ago=30)  # watched the video: 4
    assert len(_active_redos(client, pid)) >= 1
    _attempt(client, pid, tier=0, days_ago=20)  # unaided, 7 days after its redo was due
    m = client.get(f"/attempts/mastery?problem_id={pid}").json()[0]
    # 15 + 60 * 1.2 (bonus cap) * 0.85 = 76.2
    assert m["mastered"] is False and m["threshold"] == 80 and m["weight"] == 76.2
    queue_item = _active_redos(client, pid)[0]
    assert queue_item["mastery_weight"] == m["weight"]
    assert queue_item["mastered"] is False
    r = client.post("/attempts/", json={
        "problem_id": pid, "mode": "neetcode_learning", "tier_reached": 0, "outcome": "solved",
        "attempted_at": datetime.now(timezone.utc).isoformat(),
    })
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["just_mastered"] is True and body["mastered"] is True
    assert body["mastery_weight_before"] < 80 <= body["mastery_weight"]
    assert client.get(f"/attempts/mastery?problem_id={pid}").json()[0]["mastered"] is True
    assert _active_redos(client, pid) == []


def test_logging_is_blocked_until_the_redo_is_due():
    pid = _problem("Redo Lock")
    _attempt(client, pid, tier=2, days_ago=0)                  # redo in 7 days
    lock = client.get(f"/attempts/lock?problem_id={pid}").json()
    today = datetime.now(timezone.utc).date()
    assert lock["locked"] is True and lock["due_date"] == (today + timedelta(days=7)).isoformat()
    r = client.post("/attempts/", json={"problem_id": pid, "mode": "neetcode_learning", "tier_reached": 0, "outcome": "solved"})
    assert r.status_code == 409
    assert r.json()["detail"]["code"] == "redo_locked"
    assert len(client.get(f"/attempts/?problem_id={pid}").json()) == 1   # nothing logged
    # The redo can't be ticked off early either.
    rid = _active_redos(client, pid)[0]["id"]
    assert client.post(f"/redo-queue/{rid}/complete").status_code == 409
    # Dating the attempt on the due date doesn't skip the lock: the future is refused (D76).
    future = client.post("/attempts/", json={
        "problem_id": pid, "mode": "neetcode_learning", "tier_reached": 0, "outcome": "solved",
        "attempted_at": (datetime.now(timezone.utc) + timedelta(days=7)).isoformat(),
    })
    assert future.status_code == 422
    assert len(client.get(f"/attempts/?problem_id={pid}").json()) == 1
    # On the due date it opens (the clock is moved by moving the due date).
    db = TestingSessionLocal()
    try:
        db.query(models.RedoSchedule).filter(models.RedoSchedule.id == rid).update({"due_date": today})
        db.commit()
    finally:
        db.close()
    r = client.post("/attempts/", json={"problem_id": pid, "mode": "neetcode_learning", "tier_reached": 0, "outcome": "solved"})
    assert r.status_code == 201, r.text
    # A problem with no pending redo is never locked.
    other = _problem("No Lock")
    assert client.get(f"/attempts/lock?problem_id={other}").json()["locked"] is False


def test_confidence_does_not_change_weight_or_schedule():
    pid1, pid2 = _problem("Conf Low"), _problem("Conf High")
    for pid, conf in ((pid1, 1), (pid2, 5)):
        client.post("/attempts/", json={"problem_id": pid, "mode": "neetcode_learning", "tier_reached": 0,
                                        "outcome": "solved", "confidence_before": conf})
    r1, r2 = _active_redos(client, pid1)[0], _active_redos(client, pid2)[0]
    assert r1["due_date"] == r2["due_date"] and r1["mastery_weight"] == r2["mastery_weight"]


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
    assert compute_redo_dates(1, base, clean_streak=4) == [d(56)]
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
    _attempt(client, pid, tier=1, days_ago=7)               # 3-day redo clean: today's follow-up kept
    assert [r["due_date"] for r in _pending(client, pid)] == [today.isoformat()]
    _attempt(client, pid, tier=1, days_ago=0)               # follow-up clean, streak 2 -> 28 days
    pending = _pending(client, pid)
    assert [r["due_date"] for r in pending] == [(today + timedelta(days=28)).isoformat()]
    assert pending[0]["mastery_weight"] < 80                 # pattern-only solves: not mastered yet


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


def _attempt_with_wrong_tries(c, pid, wrong, outcome="unresolved", days_ago=0, tier=4):
    when = (datetime.now(timezone.utc) - timedelta(days=days_ago)).isoformat()
    return c.post("/attempts/", json={
        "problem_id": pid, "mode": "neetcode_learning", "tier_reached": tier,
        "outcome": outcome, "attempted_at": when, "debug_attempts_count": wrong,
    })


def test_wrong_tries_history_persists_across_redos():
    """Wrong tries stay on each attempt; the history sums them for the next redo."""
    pid = _problem("Wrong Tries History")
    assert client.get(f"/attempts/history?problem_id={pid}").json() == {"problem_id": pid, "attempts": 0, "wrong_tries": 0}
    assert _attempt_with_wrong_tries(client, pid, 2, days_ago=20).status_code == 201
    assert _attempt_with_wrong_tries(client, pid, 1, outcome="gave_up", days_ago=10).status_code == 201
    h = client.get(f"/attempts/history?problem_id={pid}").json()
    assert h == {"problem_id": pid, "attempts": 2, "wrong_tries": 3}


def test_wrong_tries_are_capped_per_attempt():
    pid = _problem("Wrong Tries Cap")
    assert _attempt_with_wrong_tries(client, pid, 3).status_code == 422
    assert _attempt_with_wrong_tries(client, pid, -1).status_code == 422
    aid = _attempt_with_wrong_tries(client, pid, 1).json()["id"]
    r1 = client.post(f"/attempts/{aid}/debug-attempt").json()
    assert r1["debug_attempts_count"] == 2 and r1["cap_reached"] is True
    r2 = client.post(f"/attempts/{aid}/debug-attempt").json()
    assert r2["debug_attempts_count"] == 2 and r2["suggested_tier"] == 4


def test_history_is_scoped_to_the_user():
    pid = _problem("Wrong Tries Scoped")
    assert _attempt_with_wrong_tries(client, pid, 2).status_code == 201
    other = TestClient(app)
    other.post("/auth/register", json={"email": "wrongtries@example.com", "password": "Another-pass-123", "display_name": "Other"})
    assert other.get(f"/attempts/history?problem_id={pid}").json()["wrong_tries"] == 0
