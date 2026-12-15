"""When a solve counts as late, which day it falls on, and which moments can
be logged (decisions 74-76). Each test fails without its fix."""
from datetime import date, datetime, timedelta, timezone
from types import SimpleNamespace

from tests.conftest import TestingSessionLocal, client, models
from app.services.mastery import compute_mastery


def _problem(title):
    slug = title.lower().replace(" ", "-")
    db = TestingSessionLocal()
    try:
        p = models.Problem(title=title, leetcode_url=f"https://leetcode.com/problems/{slug}/",
                           leetcode_slug=slug, difficulty="Easy", patterns=["Array"])
        db.add(p)
        db.commit()
        return p.id
    finally:
        db.close()


def _log(pid, tier, when=None, outcome="solved", **extra):
    body = {"problem_id": pid, "mode": "neetcode_learning", "tier_reached": tier, "outcome": outcome, **extra}
    if when:
        body["attempted_at"] = when
    return client.post("/attempts/", json=body)


def _pending(pid):
    return [r for r in client.get("/redo-queue/").json() if r["problem_id"] == pid]


# --- D74: the late bonus only counts a redo that is still open ---------------

def test_mark_done_then_late_solve_gets_no_bonus_like_the_preview():
    """Unaided, then "Mark done" on its redo, then pattern only 30 days late.
    The session page sees no open redo (lock due_date is null) and previews 78,
    "Log ascent". The backend used to add the bonus anyway: 81.6, mastered."""
    pid = _problem("Timing mark done")
    first = (datetime.now(timezone.utc) - timedelta(days=44)).replace(hour=10)
    assert _log(pid, 0, first.isoformat()).status_code == 201
    redo = _pending(pid)[0]
    today = datetime.now(timezone.utc).date().isoformat()
    assert client.post(f"/redo-queue/{redo['id']}/complete?today={today}").status_code == 200
    assert client.get(f"/attempts/lock?problem_id={pid}&today={today}").json()["due_date"] is None
    r = _log(pid, 1, client_date=today)
    assert r.status_code == 201
    assert r.json()["mastery_weight"] == 78.0
    assert r.json()["mastered"] is False


def test_open_redo_still_gets_the_bonus():
    pid = _problem("Timing open redo")
    first = (datetime.now(timezone.utc) - timedelta(days=44)).replace(hour=10)
    assert _log(pid, 0, first.isoformat()).status_code == 201
    r = _log(pid, 1)
    assert r.json()["mastery_weight"] == 81.6          # 60 + 45 * 1.2 * 0.4
    assert r.json()["just_mastered"] is True


def test_a_redo_closed_after_the_attempt_still_counts_for_it():
    """Replaying history: a redo ticked off later than an attempt was open
    when that attempt was logged."""
    t1 = datetime(2026, 1, 1, 12, tzinfo=timezone.utc)
    t2 = datetime(2026, 1, 20, 12, tzinfo=timezone.utc)   # 5 days after the Jan 15 redo
    redo = SimpleNamespace(due_date=date(2026, 1, 15), completed_at=t2 + timedelta(hours=1))
    a1 = SimpleNamespace(id=1, outcome="solved", tier_reached=0, attempted_at=t1, redo_schedules=[redo])
    a2 = SimpleNamespace(id=2, outcome="solved", tier_reached=1, attempted_at=t2, redo_schedules=[])
    assert round(compute_mastery([a1, a2]).weight, 2) == 80.7   # 60 + 45 * 1.15 * 0.4
    redo.completed_at = t2 - timedelta(hours=1)               # ticked off before it
    assert round(compute_mastery([a1, a2]).weight, 2) == 78.0


# --- D75: days count in the user's own time zone ------------------------------

BXL = "Europe/Brussels"


def test_redo_date_counts_from_the_users_own_day():
    """Unaided at 00:30 in Brussels on Nov 11 (23:30 UTC on Nov 10): the redo
    is 14 days after Nov 11, the day the user saw. It used to be Nov 24."""
    pid = _problem("Timing brussels redo date")
    assert _log(pid, 0, "2026-11-10T23:30:00+00:00", time_zone=BXL).status_code == 201
    assert [r["due_date"] for r in _pending(pid)] == ["2026-11-25"]


def test_late_bonus_counts_brussels_days_like_the_preview():
    """Pattern only at 00:30 in Brussels on Nov 28: 3 days after the Nov 25
    redo, as the session page counts it (60 + 45 * 1.09 * 0.4 = 79.6, not
    mastered). Before, the backend scheduled Nov 24 and saved 79.6 while the
    preview counted 4 days, 80.16, and said "Final submission"."""
    pid = _problem("Timing brussels bonus")
    assert _log(pid, 0, "2026-11-10T23:30:00+00:00", time_zone=BXL).status_code == 201
    r = _log(pid, 1, "2026-11-27T23:30:00+00:00", time_zone=BXL)
    assert r.status_code == 201
    assert r.json()["mastery_weight"] == 79.6 and r.json()["mastered"] is False
    # One Brussels day later it is 4 days late: 80.16, mastered, on both sides.
    pid2 = _problem("Timing brussels bonus 2")
    assert _log(pid2, 0, "2026-11-10T23:30:00+00:00", time_zone=BXL).status_code == 201
    r2 = _log(pid2, 1, "2026-11-28T23:30:00+00:00", time_zone=BXL)
    assert r2.json()["mastery_weight"] == 80.2 and r2.json()["just_mastered"] is True


def test_redo_lock_opens_on_the_users_own_day():
    """The redo is due Nov 25 in Brussels. At 00:30 Brussels on Nov 25 (still
    Nov 24 in UTC) the attempt is logged, not refused as early."""
    pid = _problem("Timing brussels lock")
    assert _log(pid, 0, "2026-11-10T23:30:00+00:00", time_zone=BXL).status_code == 201
    assert _log(pid, 0, "2026-11-24T22:30:00+00:00", time_zone=BXL).status_code == 409  # 23:30 Nov 24
    assert _log(pid, 0, "2026-11-24T23:30:00+00:00", time_zone=BXL).status_code == 201  # 00:30 Nov 25


def test_attempts_without_a_zone_keep_utc_days():
    """Older attempts (and callers that send no zone) keep the UTC day they
    were scheduled with, so existing histories don't change."""
    pid = _problem("Timing no zone")
    assert _log(pid, 0, "2026-11-10T23:30:00+00:00").status_code == 201
    assert [r["due_date"] for r in _pending(pid)] == ["2026-11-24"]
    pid2 = _problem("Timing bad zone")
    assert _log(pid2, 0, "2026-11-10T23:30:00+00:00", time_zone="Mars/Olympus").status_code == 201
    assert [r["due_date"] for r in _pending(pid2)] == ["2026-11-24"]
    db = TestingSessionLocal()
    try:
        assert db.query(models.Attempt).filter(models.Attempt.problem_id == pid2).one().time_zone is None
    finally:
        db.close()


def test_replay_uses_each_attempts_own_zone():
    t1 = datetime(2026, 11, 10, 23, 30, tzinfo=timezone.utc)     # Nov 11 in Brussels
    t2 = datetime(2026, 11, 27, 23, 30, tzinfo=timezone.utc)     # Nov 28 in Brussels
    redo = SimpleNamespace(due_date=date(2026, 11, 25), completed_at=None)
    a1 = SimpleNamespace(id=1, outcome="solved", tier_reached=0, attempted_at=t1, time_zone=BXL, redo_schedules=[redo])
    a2 = SimpleNamespace(id=2, outcome="solved", tier_reached=1, attempted_at=t2, time_zone=BXL, redo_schedules=[])
    assert round(compute_mastery([a1, a2]).weight, 2) == 79.62
    a2.time_zone = None                                          # Nov 27 in UTC: 2 days late
    assert round(compute_mastery([a1, a2]).weight, 2) == 79.08


# --- D76: no attempts dated in the future -------------------------------------

def test_a_future_date_cannot_skip_the_redo_lock():
    """The audit's case: an unaided solve is locked for 14 days; the same
    attempt dated 60 days ahead was accepted, got the full late bonus and
    mastered the problem (88.8). Now it is refused and nothing is saved."""
    pid = _problem("Timing future")
    assert _log(pid, 0).status_code == 201
    ahead = (datetime.now(timezone.utc) + timedelta(days=60)).isoformat()
    r = _log(pid, 0, ahead)
    assert r.status_code == 422
    assert "future" in r.json()["detail"]
    assert len(client.get(f"/attempts/?problem_id={pid}").json()) == 1
    # Also on a problem with no redo pending: a future date is never a valid moment.
    other = _problem("Timing future fresh")
    assert _log(other, 0, ahead).status_code == 422


def test_small_clock_drift_and_backdating_are_allowed():
    pid = _problem("Timing drift")
    soon = (datetime.now(timezone.utc) + timedelta(minutes=2)).isoformat()
    assert _log(pid, 0, soon).status_code == 201
    pid2 = _problem("Timing backdate")
    assert _log(pid2, 0, "2026-01-10T10:00:00+00:00").status_code == 201


def test_client_date_a_day_ahead_cannot_open_the_lock_when_the_zone_is_known():
    """client_date is allowed a day either side of the server's UTC date. With
    a real zone the server works out the user's day itself, so claiming
    tomorrow doesn't open a redo due tomorrow."""
    pid = _problem("Timing client date")
    first = datetime.now(timezone.utc) - timedelta(days=13)
    assert _log(pid, 0, first.isoformat(), time_zone="UTC").status_code == 201
    tomorrow = (datetime.now(timezone.utc) + timedelta(days=1)).date().isoformat()
    assert _pending(pid)[0]["due_date"] == tomorrow
    assert _log(pid, 0, client_date=tomorrow, time_zone="UTC").status_code == 409
