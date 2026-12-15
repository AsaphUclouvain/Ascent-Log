"""The server-owned session clock (decision 87): /session-timer and the time an attempt logs.

Time away from the page is simulated by moving the stored start back, as if the user had
spent that long on LeetCode without the app sending anything."""

from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import pytest

from app.services.session_clock import elapsed, switch_phase
from tests.conftest import TEST_USER_ID, TestingSessionLocal, client, models

T0 = datetime(2026, 12, 15, 18, 0, tzinfo=timezone.utc)


# --- the arithmetic -----------------------------------------------------------

def _clock(**kw):
    return SimpleNamespace(**{"phase": "idle", "intake_seconds": 0.0, "solve_seconds": 0.0, "running_since": None, **kw})


def test_running_phase_counts_from_its_start_and_pause_banks_it():
    c = _clock()
    switch_phase(c, "intake", T0)
    assert elapsed(c, T0 + timedelta(minutes=3)) == (180.0, 0.0)
    switch_phase(c, "solve", T0 + timedelta(minutes=3))
    switch_phase(c, "idle", T0 + timedelta(minutes=10))
    assert (c.intake_seconds, c.solve_seconds, c.running_since) == (180.0, 420.0, None)
    # Paused: an hour later nothing has moved.
    assert elapsed(c, T0 + timedelta(hours=2)) == (180.0, 420.0)


def test_a_clock_set_back_takes_no_time_away():
    c = _clock(phase="solve", solve_seconds=60.0, running_since=T0)
    assert elapsed(c, T0 - timedelta(minutes=5)) == (0.0, 60.0)


def test_naive_stored_start_reads_as_utc():
    c = _clock(phase="intake", running_since=T0.replace(tzinfo=None))
    assert elapsed(c, T0 + timedelta(seconds=30)) == (30.0, 0.0)


# --- the API ------------------------------------------------------------------

def _problem(title):
    db = TestingSessionLocal()
    try:
        p = models.Problem(title=title, leetcode_slug=title.lower().replace(" ", "-"), difficulty="Easy", patterns=[])
        db.add(p)
        db.commit()
        return p.id
    finally:
        db.close()


def _away(seconds):
    """The user spends `seconds` elsewhere: the running stretch started that much earlier."""
    db = TestingSessionLocal()
    try:
        t = db.query(models.SessionTimer).filter(models.SessionTimer.user_id == TEST_USER_ID).one()
        if t.running_since is not None:
            since = t.running_since if t.running_since.tzinfo else t.running_since.replace(tzinfo=timezone.utc)
            t.running_since = since - timedelta(seconds=seconds)
        db.commit()
    finally:
        db.close()


def _phase(pid, phase):
    r = client.put("/session-timer", json={"problem_id": pid, "phase": phase})
    assert r.status_code == 200, r.text
    return r.json()


@pytest.fixture(autouse=True)
def _no_clock():
    client.delete("/session-timer")
    yield
    client.delete("/session-timer")


def test_no_clock_before_a_start():
    r = client.get("/session-timer")
    assert r.status_code == 200 and r.json() is None


def test_time_away_counts_in_intake_and_in_solve():
    pid = _problem("Timer Away")
    t = _phase(pid, "intake")
    assert t["phase"] == "intake" and t["intake_seconds"] < 2
    _away(240)  # reading the problem on LeetCode
    t = client.get("/session-timer").json()
    assert 240 <= t["intake_seconds"] < 242 and t["solve_seconds"] == 0
    _phase(pid, "solve")
    _away(1500)  # solving on LeetCode, past the 20-minute cap
    t = client.get("/session-timer").json()
    assert t["phase"] == "solve"
    assert 240 <= t["intake_seconds"] < 242
    assert 1500 <= t["solve_seconds"] < 1502


def test_pause_stops_the_clock_and_resume_goes_on_from_it():
    pid = _problem("Timer Pause")
    _phase(pid, "intake")
    _away(100)
    paused = _phase(pid, "idle")
    assert paused["phase"] == "idle" and 100 <= paused["intake_seconds"] < 102
    _away(3600)  # paused: an hour away changes nothing
    assert client.get("/session-timer").json()["intake_seconds"] == paused["intake_seconds"]
    _phase(pid, "intake")
    _away(50)
    assert 150 <= client.get("/session-timer").json()["intake_seconds"] < 153


def test_another_problem_starts_a_new_clock_and_reset_clears_it():
    a, b = _problem("Timer A"), _problem("Timer B")
    _phase(a, "intake")
    _away(300)
    t = _phase(b, "intake")
    assert t["problem_id"] == b and t["intake_seconds"] < 2
    assert client.delete("/session-timer").status_code == 204
    assert client.get("/session-timer").json() is None


def test_unknown_problem_or_phase_is_refused():
    assert client.put("/session-timer", json={"problem_id": 999999, "phase": "intake"}).status_code == 404
    pid = _problem("Timer Bad Phase")
    assert client.put("/session-timer", json={"problem_id": pid, "phase": "running"}).status_code == 422


def _log(pid, **extra):
    r = client.post("/attempts/", json={"problem_id": pid, "mode": "neetcode_learning", "tier_reached": 0, "outcome": "solved", **extra})
    assert r.status_code == 201, r.text
    return r.json()


def test_logging_takes_the_servers_time_not_the_browsers_and_closes_the_clock():
    pid = _problem("Timer Log")
    _phase(pid, "intake")
    _away(200)
    _phase(pid, "solve")
    _away(900)
    a = _log(pid, intake_seconds=1, solve_seconds=99999)
    assert 200 <= a["intake_seconds"] <= 201
    assert 900 <= a["solve_seconds"] <= 901
    assert client.get("/session-timer").json() is None


def test_logging_without_a_clock_for_that_problem_records_no_time():
    a, b = _problem("Timer Clock On A"), _problem("Timer Log B")
    _phase(a, "intake")
    _away(60)
    logged = _log(b, intake_seconds=500, solve_seconds=500)
    assert (logged["intake_seconds"], logged["solve_seconds"]) == (0, 0)
    # The clock on the other problem is left as it was.
    assert client.get("/session-timer").json()["problem_id"] == a


def test_an_edit_cannot_change_the_logged_time():
    pid = _problem("Timer Edit")
    _phase(pid, "solve")
    _away(120)
    a = _log(pid)
    r = client.put(f"/attempts/{a['id']}", json={"intake_seconds": 5, "solve_seconds": 5, "brute_force_notes": "edited"})
    assert r.status_code == 200, r.text
    out = r.json()
    assert out["brute_force_notes"] == "edited"
    assert (out["intake_seconds"], out["solve_seconds"]) == (a["intake_seconds"], a["solve_seconds"])
