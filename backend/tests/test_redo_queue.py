from datetime import date, timedelta, datetime, timezone

from tests.conftest import TestingSessionLocal, client, models, Base, test_engine
from app.routers.attempts import compute_redo_dates

# Helper utilities
def _create_problem(title="Test Problem", difficulty="Medium", patterns=None):
    db = TestingSessionLocal()
    try:
        prob = models.Problem(
            title=title,
            leetcode_url=f"https://leetcode.com/problems/{title.lower().replace(' ', '-')}/",
            leetcode_slug=title.lower().replace(" ", "-"),
            difficulty=difficulty,
            patterns=patterns or ["Array"],
            constraints_text="",
        )
        db.add(prob)
        db.commit()
        db.refresh(prob)
        # ensure list membership for filtering tests (default NeetCode 150)
        plist = db.query(models.Group).filter(models.Group.slug == "neetcode-150").first()
        if not plist:
            plist = models.Group(name="NeetCode 150", slug="neetcode-150")
            db.add(plist)
            db.commit()
            db.refresh(plist)
        mem = models.GroupMembership(problem_id=prob.id, group_id=plist.id)
        db.add(mem)
        db.commit()
        pid = prob.id
        return pid
    finally:
        db.close()

def _seed_lists():
    db = TestingSessionLocal()
    try:
        for slug, name, curated in [("neetcode-150", "NeetCode 150", True), ("all-sql", "All SQL", False)]:
            if not db.query(models.Group).filter(models.Group.slug == slug).first():
                db.add(models.Group(name=name, slug=slug))
        db.commit()
    finally:
        db.close()

def _clear_db():
    db = TestingSessionLocal()
    try:
        db.query(models.RedoSchedule).delete()
        db.query(models.Attempt).delete()
        # keep problems/lists for isolation; but clear memberships? Keep problems
        # Actually clear everything to ensure isolation
        db.query(models.GroupMembership).delete()
        db.query(models.Problem).delete()
        # keep ProblemList definitions
        db.commit()
    finally:
        db.close()

# Ensure lists exist initially
_seed_lists()

# ---------------------------------------------------------------------------
# 1. Schedule generation by tier
# ---------------------------------------------------------------------------
def test_schedule_generation_by_tier_baseline():
    _clear_db()
    _seed_lists()
    base = date(2025, 3, 1)
    # Tier 0 -> 14 days
    assert compute_redo_dates(0, base) == [base + timedelta(days=14)]
    assert compute_redo_dates(1, base) == [base + timedelta(days=14)]
    # Tier 2 -> 7 days
    assert compute_redo_dates(2, base) == [base + timedelta(days=7)]
    # Tier 3-4 -> 3 and 10
    assert compute_redo_dates(3, base) == [base + timedelta(days=3), base + timedelta(days=10)]
    assert compute_redo_dates(4, base) == [base + timedelta(days=3), base + timedelta(days=10)]

def test_schedule_ignores_confidence_and_unresolved_returns_sooner():
    _clear_db()
    base = date(2025, 3, 1)
    # Confidence is not a parameter of the schedule any more: it only feeds insights.
    import inspect
    assert "confidence_before" not in inspect.signature(compute_redo_dates).parameters
    # Unresolved / gave up -> sooner
    assert compute_redo_dates(0, base, outcome="unresolved") == [base + timedelta(days=7)]
    assert compute_redo_dates(4, base, outcome="unresolved") == [base + timedelta(days=2), base + timedelta(days=7)]
    assert compute_redo_dates(2, base, outcome="gave_up") == [base + timedelta(days=3)]

# ---------------------------------------------------------------------------
# 2. Due-date calculation using actual attempt dates
# ---------------------------------------------------------------------------
def test_due_date_uses_actual_attempt_timestamp():
    _clear_db()
    _seed_lists()
    pid = _create_problem(title="Due Date Actual")
    # Provide explicit attempted_at far in past
    attempted_at = "2025-01-10T10:00:00Z"
    payload = {
        "problem_id": pid,
        "mode": "neetcode_learning",
        "tier_reached": 0,
        "outcome": "solved",
        "attempted_at": attempted_at,
        "confidence_before": 3,
        "intake_seconds": 60,
        "solve_seconds": 600,
    }
    resp = client.post("/attempts/", json=payload)
    assert resp.status_code == 201, resp.text
    # Tier 0 -> 14 days after 2025-01-10 => 2025-01-24
    expected_due = date(2025, 1, 24)
    # Fetch redo queue including all
    resp2 = client.get("/redo-queue/?include_completed=true")
    assert resp2.status_code == 200
    items = resp2.json()
    # Find our attempt's redo
    attempt_id = resp.json()["id"]
    redo_for_attempt = [r for r in items if r["attempt_id"] == attempt_id]
    assert len(redo_for_attempt) == 1
    assert redo_for_attempt[0]["due_date"] == expected_due.isoformat(), f"due_date should be based on attempted_at not today, got {redo_for_attempt[0]['due_date']}"

def test_due_date_tier3_adaptive_with_actual_date():
    _clear_db()
    _seed_lists()
    pid = _create_problem(title="Adaptive Actual Date")
    # Tier 3 -> 3 and 10 days from the attempt's own date (confidence ignored)
    payload = {
        "problem_id": pid,
        "mode": "neetcode_learning",
        "tier_reached": 3,
        "outcome": "solved",
        "attempted_at": "2025-02-01T12:00:00Z",
        "confidence_before": 5,
    }
    resp = client.post("/attempts/", json=payload)
    assert resp.status_code == 201, resp.text
    attempt_id = resp.json()["id"]
    resp2 = client.get("/redo-queue/?include_completed=true")
    items = [r for r in resp2.json() if r["attempt_id"] == attempt_id]
    assert len(items) == 2
    due_dates = sorted([r["due_date"] for r in items])
    assert due_dates == ["2025-02-04", "2025-02-11"], f"tier3 should be 3 and 10 days, got {due_dates}"

# ---------------------------------------------------------------------------
# 3. Queue ordering and filtering
# ---------------------------------------------------------------------------
def test_queue_ordering_deterministic():
    _clear_db()
    _seed_lists()
    # Create 3 problems with different tiers and due dates
    p1 = _create_problem(title="P Tier4 Due Yesterday")
    p2 = _create_problem(title="P Tier0 Due Yesterday")
    p3 = _create_problem(title="P Tier4 Due Tomorrow")
    # Use explicit attempted_at to control due_dates
    yesterday_attempt = (date.today() - timedelta(days=15)).isoformat()  # tier0: 14 days => due yesterday
    # For tier4: due 3 days => attempt 4 days ago => due yesterday? Let's craft.
    # Simpler: directly create attempts and then manually adjust redo due_dates via DB for deterministic test?
    # Alternative: create attempts with known due calculation and verify ordering via API logic.
    # Approach: create attempts with tier and known attempted_at, then query queue without due_before to see order.

    # Create:
    # A: tier 4, attempted 4 days ago => due = 3 days later => yesterday (due)
    a4_due_yesterday_attempt_date = (date.today() - timedelta(days=4)).isoformat() + "T10:00:00Z"
    payload_a = {"problem_id": p1, "mode": "neetcode_learning", "tier_reached": 4, "outcome": "solved", "attempted_at": a4_due_yesterday_attempt_date}
    resp_a = client.post("/attempts/", json=payload_a)
    assert resp_a.status_code == 201

    # B: tier0, attempted 15 days ago => due yesterday (same date, lower tier)
    a0_due_yesterday_date = (date.today() - timedelta(days=15)).isoformat() + "T10:00:00Z"
    payload_b = {"problem_id": p2, "mode": "neetcode_learning", "tier_reached": 0, "outcome": "solved", "attempted_at": a0_due_yesterday_date}
    resp_b = client.post("/attempts/", json=payload_b)
    assert resp_b.status_code == 201

    # C: tier4, attempted today => due in 3 days => future (upcoming)
    today_date = date.today().isoformat() + "T10:00:00Z"
    payload_c = {"problem_id": p3, "mode": "neetcode_learning", "tier_reached": 4, "outcome": "solved", "attempted_at": today_date}
    resp_c = client.post("/attempts/", json=payload_c)
    assert resp_c.status_code == 201

    # Fetch queue (active only)
    resp = client.get("/redo-queue/")
    assert resp.status_code == 200
    items = resp.json()
    # Filter to only our 3 problems? There may be 4 redo rows (tier4 creates 2 rows). We have p1 tier4 creates 2 rows (due yesterday and due in 6 days). So ordering should be:
    # Priority: due items first (due <= today) before upcoming, regardless of tier.
    # Within due, tier4 before tier0, then earlier due_date.
    # So expected order: p1's first redo (tier4, due yesterday) should be before p2 (tier0, due yesterday), before p3 upcoming tier4, before p1's second redo (tier4 due future)
    # Let's extract relevant items
    # Find due dates
    p1_id = p1
    p2_id = p2
    p3_id = p3
    # Map
    # We'll check ordering condition: all due items appear before upcoming items.
    today_str = date.today().isoformat()
    due_items = [r for r in items if r["due_date"] <= today_str]
    upcoming_items = [r for r in items if r["due_date"] > today_str]
    # due_items should come first in list
    assert len(due_items) >= 2
    # First item in full list should be due
    assert items[0]["due_date"] <= today_str, "first item should be due"
    # Within due, tier should be descending
    if len(due_items) >= 2:
        # due_items order in overall list should match tier desc
        # Check that due tier4 appears before due tier0
        due_tiers = [r["tier_at_creation"] for r in due_items]
        # Should be descending or at least first is 4
        assert due_tiers[0] >= due_tiers[1], f"due items tier ordering failed: {due_tiers}"

def _ago(days: int) -> str:
    """An attempt time `days` ago. Redos can't be logged before they are due and
    attempts can't be dated in the future (D76), so the first attempt is
    backdated and the redo is logged now."""
    return (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()


def _complete_on_due(redo_id: int):
    """Complete a redo once it is due (it can't be ticked off before then):
    move its due date to today, as if the days had passed."""
    db = TestingSessionLocal()
    try:
        row = db.get(models.RedoSchedule, redo_id)
        row.due_date = datetime.now(timezone.utc).date()
        db.commit()
    finally:
        db.close()
    return client.post(f"/redo-queue/{redo_id}/complete")


def test_queue_filtering_include_completed():
    _clear_db()
    _seed_lists()
    pid = _create_problem(title="Filtering Test")
    payload = {"problem_id": pid, "mode": "neetcode_learning", "tier_reached": 2, "outcome": "solved"}
    resp = client.post("/attempts/", json=payload)
    assert resp.status_code == 201
    # Get redo id
    redo_items = client.get("/redo-queue/").json()
    assert len(redo_items) == 1
    redo_id = redo_items[0]["id"]
    # Complete it
    early = client.post(f"/redo-queue/{redo_id}/complete")
    assert early.status_code == 409, "a redo can't be completed before its due date"
    comp = _complete_on_due(redo_id)
    assert comp.status_code == 200
    # Default queue should exclude completed
    active = client.get("/redo-queue/").json()
    assert len([r for r in active if r["id"] == redo_id]) == 0, "completed should be excluded by default"
    # With include_completed, should appear
    all_items = client.get("/redo-queue/?include_completed=true").json()
    assert any(r["id"] == redo_id for r in all_items), "completed should appear with flag"
    # Completed should have status completed
    completed_item = next(r for r in all_items if r["id"] == redo_id)
    assert completed_item["status"] == "completed"

def test_queue_filtering_due_before():
    _clear_db()
    _seed_lists()
    pid = _create_problem(title="Due Before Test")
    # Create tier0 attempt today -> due in 14 days
    resp = client.post("/attempts/", json={"problem_id": pid, "mode": "neetcode_learning", "tier_reached": 0, "outcome": "solved"})
    assert resp.status_code == 201
    tomorrow = (date.today() + timedelta(days=1)).isoformat()
    far = (date.today() + timedelta(days=20)).isoformat()
    # due_before tomorrow should be empty (due is 14 days)
    res_tomorrow = client.get(f"/redo-queue/?due_before={tomorrow}")
    assert res_tomorrow.status_code == 200
    assert len(res_tomorrow.json()) == 0
    # due_before far future should include
    res_far = client.get(f"/redo-queue/?due_before={far}")
    assert len(res_far.json()) == 1

# ---------------------------------------------------------------------------
# 4. Deduplication of active redo entries
# ---------------------------------------------------------------------------
def test_deduplication_prevents_active_duplicates():
    _clear_db()
    _seed_lists()
    pid = _create_problem(title="Dedup Problem")
    # First attempt tier 4 -> creates 2 redo rows in DB (spaced 3d + 10d)
    resp1 = client.post("/attempts/", json={"problem_id": pid, "mode": "neetcode_learning", "tier_reached": 4, "outcome": "solved", "attempted_at": _ago(3)})
    assert resp1.status_code == 201
    # Active queue is deduplicated by problem: only the next due per problem surfaces,
    # so even though DB has 2 rows, queue shows 1 (prevents noisy duplicates).
    items1 = client.get("/redo-queue/").json()
    assert len([r for r in items1 if r["problem_id"] == pid]) == 1, "active queue should deduplicate to 1 per problem"
    # Verify DB still keeps both spaced rows for audit/history
    db = TestingSessionLocal()
    try:
        db_rows = db.query(models.RedoSchedule).join(models.Attempt).filter(models.Attempt.problem_id == pid).all()
        assert len(db_rows) == 2, f"DB should keep spaced sequence (2 rows) for tier4, got {len(db_rows)}"
        # Both should be active in DB initially (status active), queue dedup hides one
        active_db = [r for r in db_rows if r.status == "active"]
        assert len(active_db) == 2
    finally:
        db.close()
    # Second attempt for same problem (the 3-day redo, done clean): the 3-day row is
    # superseded, the 10-day follow-up stays, and the new clean solve adds nothing
    # because its 21-day date comes after the follow-up.
    resp2 = client.post("/attempts/", json={"problem_id": pid, "mode": "neetcode_learning", "tier_reached": 1, "outcome": "solved", "confidence_before": 5})
    assert resp2.status_code == 201
    active_after = client.get("/redo-queue/").json()
    active_for_pid = [r for r in active_after if r["problem_id"] == pid]
    assert len(active_for_pid) == 1, f"expected 1 active after dedup, got {len(active_for_pid)}: {active_for_pid}"
    assert active_for_pid[0]["attempt_id"] == resp1.json()["id"]
    assert active_for_pid[0]["due_date"] == (date.today() + timedelta(days=7)).isoformat()
    # The fulfilled 3-day row is kept for audit as superseded
    all_items = client.get("/redo-queue/?include_completed=true&include_superseded=true").json()
    superseded = [r for r in all_items if r["problem_id"] == pid and r["status"] == "superseded"]
    assert len(superseded) == 1, f"only the 3-day redo should be superseded, got {superseded}"
    assert superseded[0]["due_date"] == date.today().isoformat()

def test_deduplication_keeps_history_auditability():
    _clear_db()
    _seed_lists()
    pid = _create_problem(title="Audit History")
    resp1 = client.post("/attempts/", json={"problem_id": pid, "mode": "neetcode_learning", "tier_reached": 2, "outcome": "solved", "attempted_at": _ago(7)})
    assert resp1.status_code == 201
    first_attempt_id = resp1.json()["id"]
    resp2 = client.post("/attempts/", json={"problem_id": pid, "mode": "neetcode_learning", "tier_reached": 0, "outcome": "solved"})
    assert resp2.status_code == 201
    # Check DB directly for superseded status
    db = TestingSessionLocal()
    try:
        redo_rows = db.query(models.RedoSchedule).join(models.Attempt).filter(models.Attempt.problem_id == pid).all()
        assert len(redo_rows) == 2, "should have 2 total rows history (1+1) after dedup; first tier2 was 1, second tier0 is 1"
        superseded = [r for r in redo_rows if r.status == "superseded"]
        assert len(superseded) == 1
        assert superseded[0].attempt_id == first_attempt_id
        assert "superseded" in (superseded[0].reason or "")
    finally:
        db.close()

def test_hard_problem_spaced_sequence_preserved_but_single_active():
    _clear_db()
    _seed_lists()
    pid = _create_problem(title="Hard Spaced")
    # Tier 3 should create 2 rows in DB (3d + 10d) but queue deduplicates to 1 active per problem
    resp = client.post("/attempts/", json={"problem_id": pid, "mode": "neetcode_learning", "tier_reached": 3, "outcome": "solved"})
    assert resp.status_code == 201
    # DB should have 2 rows (spaced sequence preserved for audit)
    db = TestingSessionLocal()
    try:
        db_rows = db.query(models.RedoSchedule).join(models.Attempt).filter(models.Attempt.problem_id == pid).all()
        assert len(db_rows) == 2, f"tier3 should create 2 DB rows for spaced sequence, got {len(db_rows)}"
        due_dates = sorted([r.due_date.isoformat() for r in db_rows])
        # due dates should be spaced (3d and 10d from today)
        today = date.today()
        expected = sorted([(today + timedelta(days=3)).isoformat(), (today + timedelta(days=10)).isoformat()])
        assert due_dates == expected, f"spaced dates mismatch {due_dates} vs {expected}"
    finally:
        db.close()
    # Active queue should surface only 1 per problem (next due) to avoid noisy duplicates
    active = client.get("/redo-queue/").json()
    assert len([r for r in active if r["problem_id"] == pid]) == 1
    # The surfaced one should be the earliest due (3d)
    assert active[0]["due_date"] == (date.today() + timedelta(days=3)).isoformat()
    # Audit query should still see both
    all_rows = client.get("/redo-queue/?include_completed=true&include_superseded=true").json()
    assert len([r for r in all_rows if r["problem_id"] == pid]) == 2

def test_active_queue_integrity_one_per_problem():
    _clear_db()
    _seed_lists()
    # Create 3 problems each with tier4 (each would create 2 DB rows, but queue dedupes to 1 per problem)
    pids = [_create_problem(title=f"Prob {i}") for i in range(3)]
    for pid in pids:
        resp = client.post("/attempts/", json={"problem_id": pid, "mode": "neetcode_learning", "tier_reached": 4, "outcome": "solved"})
        assert resp.status_code == 201
    active = client.get("/redo-queue/").json()
    # Should have exactly 3 active entries (one per problem), not 6
    assert len(active) == 3, f"active queue should deduplicate to 1 per problem, got {len(active)}"
    # No problem should appear twice
    prob_ids = [r["problem_id"] for r in active]
    assert len(prob_ids) == len(set(prob_ids)), f"duplicate problem in active queue {prob_ids}"
    # DB should have 6 rows total (2 per problem) for audit
    db = TestingSessionLocal()
    try:
        total = db.query(models.RedoSchedule).count()
        assert total == 6
    finally:
        db.close()
    # Audit via include should return all 6
    all_rows = client.get("/redo-queue/?include_completed=true&include_superseded=true").json()
    assert len(all_rows) == 6

def test_new_attempt_keeps_tier34_follow_up():
    _clear_db()
    _seed_lists()
    pid = _create_problem(title="Keep Follow Up")
    # First hard attempt -> 2 DB rows (3d + 10d), 1 surfaced
    client.post("/attempts/", json={"problem_id": pid, "mode": "neetcode_learning", "tier_reached": 4, "outcome": "solved", "attempted_at": _ago(3)})
    assert len(client.get("/redo-queue/").json()) == 1
    # Clean redo logged: the 3-day row closes, the 10-day follow-up stays the next review
    r = client.post("/attempts/", json={"problem_id": pid, "mode": "neetcode_learning", "tier_reached": 0, "outcome": "solved"})
    assert r.status_code == 201, r.text
    active = [r for r in client.get("/redo-queue/").json() if r["problem_id"] == pid]
    assert len(active) == 1
    assert active[0]["tier_at_creation"] == 4
    assert active[0]["due_date"] == (date.today() + timedelta(days=7)).isoformat()
    all_rows = client.get("/redo-queue/?include_completed=true&include_superseded=true").json()
    assert len([r for r in all_rows if r["problem_id"] == pid]) == 2
    assert len([r for r in all_rows if r["status"] == "superseded"]) == 1

# ---------------------------------------------------------------------------
# 5. Snooze behavior and capped delay logic
# ---------------------------------------------------------------------------
def test_snooze_capped_delay_and_logging():
    _clear_db()
    _seed_lists()
    pid = _create_problem(title="Snooze Cap Tier0")
    resp = client.post("/attempts/", json={"problem_id": pid, "mode": "neetcode_learning", "tier_reached": 0, "outcome": "solved"})
    assert resp.status_code == 201
    redo_id = client.get("/redo-queue/").json()[0]["id"]
    original_due = client.get("/redo-queue/").json()[0]["due_date"]
    # Try to snooze 10 days with reason -> cap 7 for tier 0
    snooze_resp = client.post(f"/redo-queue/{redo_id}/snooze", json={"days": 10, "reason": "focus on graphs this week"})
    assert snooze_resp.status_code == 200
    data = snooze_resp.json()
    assert data["requested_days"] == 10
    assert data["applied_days"] == 7, f"tier0 cap should be 7, got {data['applied_days']}"
    assert data["was_capped"] is True
    assert data["cap_for_tier"] == 7
    assert data["snoozed_count"] == 1
    # Check due_date shifted by 7 not 10
    from datetime import date as d
    expected_due = (d.fromisoformat(original_due) + timedelta(days=7)).isoformat()
    assert data["new_due_date"] == expected_due
    # Verify item now status snoozed and reason logged
    item = next(r for r in client.get("/redo-queue/").json() if r["id"] == redo_id)
    assert item["status"] == "snoozed"
    assert item["snoozed_count"] == 1
    assert "focus on graphs" in item["reason"]

def test_snooze_tier3_capped_to_3():
    _clear_db()
    _seed_lists()
    pid = _create_problem(title="Snooze Cap Tier3")
    resp = client.post("/attempts/", json={"problem_id": pid, "mode": "neetcode_learning", "tier_reached": 3, "outcome": "solved"})
    assert resp.status_code == 201
    # tier3 creates 2 rows, take first
    redo_id = client.get("/redo-queue/").json()[0]["id"]
    snooze_resp = client.post(f"/redo-queue/{redo_id}/snooze", json={"days": 5, "reason": "need more time"})
    assert snooze_resp.status_code == 200
    assert snooze_resp.json()["applied_days"] == 3
    assert snooze_resp.json()["cap_for_tier"] == 3

def test_snooze_requires_reason_capped_body():
    _clear_db()
    _seed_lists()
    pid = _create_problem(title="Snooze Reason")
    client.post("/attempts/", json={"problem_id": pid, "mode": "neetcode_learning", "tier_reached": 2, "outcome": "solved"})
    redo_id = client.get("/redo-queue/").json()[0]["id"]
    # Query param fallback still works (legacy) but ideally with body reason
    resp = client.post(f"/redo-queue/{redo_id}/snooze?days=2")
    assert resp.status_code == 200
    # Should have snoozed
    assert resp.json()["applied_days"] == 2

def test_snooze_increment_and_audit_trail():
    _clear_db()
    _seed_lists()
    pid = _create_problem(title="Snooze Audit")
    client.post("/attempts/", json={"problem_id": pid, "mode": "neetcode_learning", "tier_reached": 2, "outcome": "solved"})
    redo_id = client.get("/redo-queue/").json()[0]["id"]
    client.post(f"/redo-queue/{redo_id}/snooze", json={"days": 2, "reason": "first pause"})
    second = client.post(f"/redo-queue/{redo_id}/snooze", json={"days": 1, "reason": "second pause"})
    assert second.json()["snoozed_count"] == 2
    item = next(r for r in client.get("/redo-queue/").json() if r["id"] == redo_id)
    assert "first pause" in item["reason"]
    assert "second pause" in item["reason"]

def test_snooze_cannot_snooze_completed():
    _clear_db()
    _seed_lists()
    pid = _create_problem(title="Cannot Snooze Completed")
    client.post("/attempts/", json={"problem_id": pid, "mode": "neetcode_learning", "tier_reached": 1, "outcome": "solved"})
    redo_id = client.get("/redo-queue/").json()[0]["id"]
    assert _complete_on_due(redo_id).status_code == 200
    resp = client.post(f"/redo-queue/{redo_id}/snooze", json={"days": 1, "reason": "try snooze completed"})
    assert resp.status_code == 400

def test_complete_sets_status_and_last_reviewed():
    _clear_db()
    _seed_lists()
    pid = _create_problem(title="Complete Status")
    client.post("/attempts/", json={"problem_id": pid, "mode": "neetcode_learning", "tier_reached": 2, "outcome": "solved"})
    redo_id = client.get("/redo-queue/").json()[0]["id"]
    comp = _complete_on_due(redo_id)
    assert comp.json()["status"] == "completed"
    item = next(r for r in client.get("/redo-queue/?include_completed=true").json() if r["id"] == redo_id)
    assert item["status"] == "completed"
    assert item["completed_at"] is not None
    assert item["last_reviewed_at"] is not None

def test_snooze_total_cap_per_problem():
    _clear_db()
    _seed_lists()
    pid = _create_problem(title="Snooze Cap")
    client.post("/attempts/", json={"problem_id": pid, "mode": "neetcode_learning", "tier_reached": 0, "outcome": "solved"})
    redo_id = client.get("/redo-queue/").json()[0]["id"]
    assert client.get("/redo-queue/").json()[0]["snoozes_left"] == 3
    for i in range(3):
        r = client.post(f"/redo-queue/{redo_id}/snooze", json={"days": 1, "reason": f"pause {i}"})
        assert r.status_code == 200, r.text
        assert r.json()["snoozes_left"] == 2 - i
    fourth = client.post(f"/redo-queue/{redo_id}/snooze", json={"days": 1, "reason": "one more"})
    assert fourth.status_code == 409
    assert "Snooze limit reached" in fourth.json()["detail"]
    item = client.get("/redo-queue/").json()[0]
    assert item["snoozed_count"] == 3 and item["snoozes_left"] == 0
    # Logging an attempt closes those redos, so the count starts over.
    # Move the clock to the due date by moving the due date to today (D76: no future dates).
    db = TestingSessionLocal()
    try:
        db.query(models.RedoSchedule).filter(models.RedoSchedule.id == redo_id).update({"due_date": date.today()})
        db.commit()
    finally:
        db.close()
    r = client.post("/attempts/", json={"problem_id": pid, "mode": "neetcode_learning", "tier_reached": 2, "outcome": "solved"})
    assert r.status_code == 201, r.text
    assert client.get("/redo-queue/").json()[0]["snoozes_left"] == 3


def test_snooze_cap_counts_both_redos_of_a_tier34_pair():
    _clear_db()
    _seed_lists()
    pid = _create_problem(title="Snooze Cap Pair")
    client.post("/attempts/", json={"problem_id": pid, "mode": "neetcode_learning", "tier_reached": 4, "outcome": "solved"})
    rows = sorted(
        [r for r in client.get("/redo-queue/?include_completed=true").json() if r["problem_id"] == pid],
        key=lambda r: r["due_date"],
    )
    first, second = rows[0]["id"], rows[1]["id"]
    assert client.post(f"/redo-queue/{first}/snooze", json={"days": 1, "reason": "a"}).status_code == 200
    assert client.post(f"/redo-queue/{second}/snooze", json={"days": 1, "reason": "b"}).status_code == 200
    assert client.post(f"/redo-queue/{first}/snooze", json={"days": 1, "reason": "c"}).status_code == 200
    assert client.post(f"/redo-queue/{second}/snooze", json={"days": 1, "reason": "d"}).status_code == 409
