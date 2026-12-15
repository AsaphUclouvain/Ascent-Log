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
