"""The practice streak (services/streak.py, GET /stats/streak, POST /stats/practice-days)."""

from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from fastapi.testclient import TestClient

from app.main import app
from app.services.streak import Streak, compute_streak
from tests.conftest import TestingSessionLocal, client, models

TODAY = date(2026, 12, 15)


def _d(days_ago: int) -> date:
    return TODAY - timedelta(days=days_ago)


# --- compute_streak -----------------------------------------------------------

def test_no_days_no_streak():
    assert compute_streak([], TODAY) == Streak(current=0, best=0, today_counted=False, last_day=None)


def test_run_ending_today_counts_today():
    s = compute_streak([_d(0), _d(1), _d(2)], TODAY)
    assert (s.current, s.best, s.today_counted, s.last_day) == (3, 3, True, TODAY)


def test_today_not_counted_yet_keeps_yesterdays_run():
    s = compute_streak([_d(1), _d(2)], TODAY)
    assert (s.current, s.best, s.today_counted) == (2, 2, False)


def test_a_missed_day_ends_the_current_run_but_best_stays():
    # 5-day run, then a gap of two days (yesterday and the day before were missed).
    s = compute_streak([_d(n) for n in range(3, 8)], TODAY)
    assert (s.current, s.best, s.today_counted, s.last_day) == (0, 5, False, _d(3))
    # Back today: a new run of 1, best still 5.
    s = compute_streak([_d(0)] + [_d(n) for n in range(3, 8)], TODAY)
    assert (s.current, s.best) == (1, 5)


def test_duplicates_and_future_days_are_ignored():
    s = compute_streak([_d(0), _d(0), _d(1), TODAY + timedelta(days=1)], TODAY)
    assert (s.current, s.best, s.last_day) == (2, 2, TODAY)


# --- API ----------------------------------------------------------------------

def _clear():
    db = TestingSessionLocal()
    try:
        db.query(models.PracticeDay).delete()
        db.query(models.RedoSchedule).delete()
        db.query(models.Attempt).delete()
        db.query(models.GroupMembership).delete()
        db.query(models.Problem).delete()
        db.commit()
    finally:
        db.close()


def _problem(title):
    db = TestingSessionLocal()
    try:
        p = models.Problem(title=title, leetcode_slug=title.lower().replace(" ", "-"), difficulty="Easy", patterns=[])
        db.add(p)
        db.commit()
        return p.id
    finally:
        db.close()


def _attempt(pid, at, outcome="solved", tier=0):
    db = TestingSessionLocal()
    try:
        db.add(models.Attempt(problem_id=pid, mode="all", tier_reached=tier, outcome=outcome, attempted_at=at))
        db.commit()
    finally:
        db.close()


def _brussels_noon(days_ago: int) -> datetime:
    """Noon in Brussels `days_ago` days before today in Brussels, as UTC."""
    zone = ZoneInfo("Europe/Brussels")
    day = datetime.now(zone).date() - timedelta(days=days_ago)
    return datetime(day.year, day.month, day.day, 12, tzinfo=zone).astimezone(timezone.utc)


def test_unsolved_attempts_count_toward_the_streak():
    _clear()
    pid = _problem("Streak Unsolved")
    _attempt(pid, _brussels_noon(1), outcome="gave_up", tier=4)
    _attempt(pid, _brussels_noon(2), outcome="unresolved", tier=2)
    _attempt(pid, _brussels_noon(3))
    r = client.get("/stats/streak?tz=Europe/Brussels")
    assert r.status_code == 200, r.text
    body = r.json()
    assert (body["current"], body["best"], body["today_counted"]) == (3, 3, False)


def test_starting_a_session_counts_today_once():
    _clear()
    pid = _problem("Streak Session")
    _attempt(pid, _brussels_noon(1))
    r = client.post("/stats/practice-days?tz=Europe/Brussels")
    assert r.status_code == 200, r.text
    assert (r.json()["current"], r.json()["today_counted"]) == (2, True)
    # A second mark the same day changes nothing.
    again = client.post("/stats/practice-days?tz=Europe/Brussels").json()
    assert again["current"] == 2
    db = TestingSessionLocal()
    try:
        assert db.query(models.PracticeDay).count() == 1
    finally:
        db.close()
    assert client.get("/stats/streak?tz=Europe/Brussels").json()["current"] == 2


def test_streak_is_per_user():
    _clear()
    client.post("/stats/practice-days?tz=Europe/Brussels")
    other = TestClient(app)
    other.post("/auth/register", json={"email": "streak-other@example.com", "password": "Another-pass-123"})
    body = other.get("/stats/streak?tz=Europe/Brussels").json()
    assert (body["current"], body["best"], body["last_day"]) == (0, 0, None)


def test_streak_needs_sign_in():
    anon = TestClient(app)
    assert anon.get("/stats/streak").status_code == 401
    assert anon.post("/stats/practice-days").status_code == 401
