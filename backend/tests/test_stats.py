from datetime import datetime, timedelta, timezone

from tests.conftest import TestingSessionLocal, client, models, Base


def _clear():
    db = TestingSessionLocal()
    try:
        db.query(models.RedoSchedule).delete()
        db.query(models.Attempt).delete()
        db.query(models.ProblemListMembership).delete()
        db.query(models.Problem).delete()
        db.commit()
    finally:
        db.close()


def _create_problem(title, patterns, list_slug="test-list"):
    db = TestingSessionLocal()
    try:
        prob = models.Problem(
            title=title,
            leetcode_url=f"https://leetcode.com/problems/{title.lower().replace(' ', '-')}/",
            leetcode_slug=title.lower().replace(" ", "-"),
            difficulty="Medium",
            patterns=patterns,
            constraints_text="",
        )
        db.add(prob)
        db.commit()
        db.refresh(prob)
        plist = db.query(models.ProblemList).filter(models.ProblemList.slug == list_slug).first()
        if not plist:
            plist = models.ProblemList(name=list_slug, slug=list_slug, is_curated=False)
            db.add(plist)
            db.commit()
            db.refresh(plist)
        # ensure membership
        if not db.query(models.ProblemListMembership).filter_by(problem_id=prob.id, list_id=plist.id).first():
            db.add(models.ProblemListMembership(problem_id=prob.id, list_id=plist.id))
            db.commit()
        return prob.id
    finally:
        db.close()


def _add_attempt(problem_id, tier, outcome="solved", confidence=None, days_ago=0, intake=30, solve=300):
    attempted_at = datetime.now(timezone.utc) - timedelta(days=days_ago)
    db = TestingSessionLocal()
    try:
        att = models.Attempt(
            problem_id=problem_id,
            mode="neetcode_learning",
            tier_reached=tier,
            outcome=outcome,
            confidence_before=confidence,
            intake_seconds=intake,
            solve_seconds=solve,
            attempted_at=attempted_at,
        )
        db.add(att)
        db.commit()
        db.refresh(att)
        return att.id
    finally:
        db.close()


# ensure neetcode-150 exists for default filter
def _ensure_lists():
    db = TestingSessionLocal()
    try:
        for slug, name, cur in [("neetcode-150", "NeetCode 150", True), ("test-list", "Test List", False), ("leetcode-practice", "LeetCode Practice", False), ("sql-practice", "SQL Practice", False)]:
            if not db.query(models.ProblemList).filter(models.ProblemList.slug == slug).first():
                db.add(models.ProblemList(name=name, slug=slug, is_curated=cur))
        db.commit()
    finally:
        db.close()


_ensure_lists()


def test_pattern_mastery_unresolved_penalized_vs_solved():
    _clear()
    _ensure_lists()
    # Use test-list to isolate
    p1 = _create_problem("Unresolved Penalty A", ["Sliding Window"], list_slug="test-list")
    p2 = _create_problem("Solved Strong B", ["Sliding Window"], list_slug="test-list")
    # Same tier (0) but one unresolved should be 0 quality vs 1.0
    _add_attempt(p1, tier=0, outcome="unresolved", confidence=5, days_ago=0)
    _add_attempt(p2, tier=0, outcome="solved", confidence=5, days_ago=0)
    # Need separate patterns to compare? Use different patterns to isolate
    # Actually both same pattern, so they aggregate. Let's create separate problems per pattern
    # Clear and recreate with distinct patterns
    _clear()
    _ensure_lists()
    pa = _create_problem("Pat Unresolved", ["Array"], list_slug="test-list")
    pb = _create_problem("Pat Solved", ["DP"], list_slug="test-list")
    _add_attempt(pa, tier=0, outcome="unresolved", days_ago=0)
    _add_attempt(pb, tier=0, outcome="solved", days_ago=0)
    resp = client.get("/stats/patterns?list=test-list")
    assert resp.status_code == 200, resp.text
    data = {x["pattern"]: x for x in resp.json()}
    # Array pattern has unresolved -> mastery should be 0 or very low
    assert data["Array"]["decay_score"] == 0 or data["Array"]["decay_score"] < 0.1, f"unresolved should be penalized {data['Array']}"
    assert data["Array"]["mastery_score"] is not None and data["Array"]["mastery_score"] < 0.1
    # DP pattern has solved tier0 -> high mastery
    # A single attempt is low-evidence, so the map score is damped on purpose
    # (evidence_factor), but quality (mastery_score) stays high.
    assert data["DP"]["decay_score"] > data["Array"]["decay_score"], f"solved tier0 should beat unresolved {data['DP']}"
    assert data["DP"]["is_low_confidence"] is True
    assert data["DP"]["mastery_score"] > 0.9
    # tier_0_1_rate should also reflect solved-only (unresolved not counted)
    assert data["Array"]["tier_0_1_rate"] == 0
    assert data["DP"]["tier_0_1_rate"] == 1.0


def test_pattern_mastery_tier_weighting():
    _clear()
    _ensure_lists()
    p_strong = _create_problem("Strong Tier0", ["Two Pointers"], list_slug="test-list")
    p_weak = _create_problem("Weak Tier4", ["Two Pointers"], list_slug="test-list")
    # Same pattern, but different tiers: strong vs weak
    # Create two attempts same pattern, different tier, same recency
    # Use same problem? Need same pattern aggregate: both problems have same pattern "Two Pointers"
    # So they will aggregate into one pattern stat
    # Let's use separate patterns to compare
    _clear()
    _ensure_lists()
    p_a = _create_problem("Tier0 Pattern", ["Binary Search"], list_slug="test-list")
    p_b = _create_problem("Tier4 Pattern", ["Graph"], list_slug="test-list")
    _add_attempt(p_a, tier=0, outcome="solved", days_ago=0)
    _add_attempt(p_b, tier=4, outcome="solved", days_ago=0)
    resp = client.get("/stats/patterns?list=test-list")
    data = {x["pattern"]: x for x in resp.json()}
    assert data["Binary Search"]["decay_score"] > data["Graph"]["decay_score"]
    assert data["Binary Search"]["mastery_score"] > 0.8
    assert data["Graph"]["mastery_score"] < 0.2


def test_pattern_mastery_recency_weighted():
    _clear()
    _ensure_lists()
    p_recent = _create_problem("Recent Mastery", ["RecentPat"], list_slug="test-list")
    p_old = _create_problem("Old Mastery", ["OldPat"], list_slug="test-list")
    # Both have same tier0 solved, but one is 60 days ago, one is today
    _add_attempt(p_old, tier=0, outcome="solved", days_ago=60)
    _add_attempt(p_recent, tier=0, outcome="solved", days_ago=0)
    resp = client.get("/stats/patterns?list=test-list")
    data = {x["pattern"]: x for x in resp.json()}
    # Recent should have higher mastery than old, due to recency weighting
    assert data["RecentPat"]["decay_score"] > data["OldPat"]["decay_score"], f"recent {data['RecentPat']} vs old {data['OldPat']}"
    # Old should be decayed significantly (exp(-60/30)=0.13)
    assert data["OldPat"]["decay_score"] < 0.3
    assert data["RecentPat"]["mastery_score"] > 0.9
    # Weighted evidence should reflect recency: recent has higher weight sum
    assert data["RecentPat"]["weighted_evidence"] > data["OldPat"]["weighted_evidence"]


def test_pattern_mastery_recency_weighted_mixed_old_strong_vs_recent_weak():
    _clear()
    _ensure_lists()
    # Test that weighted average properly handles mixed recency: old strong (tier0) + recent weak (tier4)
    # Mastery should be dominated by recent weak if recent weight dominates
    p = _create_problem("Mixed Pattern", ["Mixed"], list_slug="test-list")
    _add_attempt(p, tier=0, outcome="solved", days_ago=60)  # old strong
    _add_attempt(p, tier=4, outcome="solved", days_ago=0)   # recent weak
    resp = client.get("/stats/patterns?list=test-list")
    data = {x["pattern"]: x for x in resp.json()}
    # Weighted mastery should be closer to recent weak (0.05) than old strong (1.0)
    # With 60 days old weight ~0.13, recent weight 1.0, weighted avg ~ (1*0.13 +0.05*1)/1.13 ~0.16
    assert data["Mixed"]["mastery_score"] < 0.3, f"recent weak should dominate {data['Mixed']}"
    # Now reverse: recent strong, old weak
    _clear()
    _ensure_lists()
    p2 = _create_problem("Mixed2", ["Mixed2"], list_slug="test-list")
    _add_attempt(p2, tier=4, outcome="solved", days_ago=60)
    _add_attempt(p2, tier=0, outcome="solved", days_ago=0)
    resp = client.get("/stats/patterns?list=test-list")
    data = {x["pattern"]: x for x in resp.json()}
    assert data["Mixed2"]["mastery_score"] > 0.7


def test_calibration_overconfidence_vs_well_calibrated():
    _clear()
    _ensure_lists()
    p = _create_problem("Calib Prob", ["Calib"], list_slug="test-list")
    # Overconfident: high confidence 5 but low quality (tier4 solved) and unresolved
    _add_attempt(p, tier=4, outcome="solved", confidence=5, days_ago=0)
    _add_attempt(p, tier=0, outcome="unresolved", confidence=5, days_ago=0)
    _add_attempt(p, tier=3, outcome="solved", confidence=5, days_ago=0)
    resp = client.get("/stats/calibration?list=test-list")
    assert resp.status_code == 200
    data = resp.json()
    # Should detect overconfidence: high confidence with low quality
    assert data["overconfidence_rate"] is not None
    assert data["overconfidence_rate"] > 0.5, f"should be overconfident {data}"
    assert data["mean_abs_error"] is not None and data["mean_abs_error"] > 0.4
    assert data["well_calibrated_rate"] is not None and data["well_calibrated_rate"] < 0.5


def test_calibration_well_calibrated_low_error():
    _clear()
    _ensure_lists()
    p = _create_problem("Calib Good", ["CalibGood"], list_slug="test-list")
    # Well calibrated: high confidence with high quality, low confidence with low quality
    _add_attempt(p, tier=0, outcome="solved", confidence=5, days_ago=0)  # conf 1.0, quality 1.0 -> error 0
    _add_attempt(p, tier=0, outcome="solved", confidence=5, days_ago=0)
    _add_attempt(p, tier=4, outcome="solved", confidence=1, days_ago=0)  # conf 0.0, quality 0.05 -> error 0.05
    _add_attempt(p, tier=4, outcome="unresolved", confidence=1, days_ago=0)  # conf 0, quality 0 -> error 0
    _add_attempt(p, tier=1, outcome="solved", confidence=4, days_ago=0)  # conf 0.75, quality 0.85 -> error 0.1
    resp = client.get("/stats/calibration?list=test-list")
    data = resp.json()
    assert data["mean_abs_error"] is not None and data["mean_abs_error"] < 0.2, f"well calibrated should have low error {data}"
    assert data["well_calibrated_rate"] > 0.7
    assert data["overconfidence_rate"] < 0.3


def test_calibration_solved_only_averages_and_correlation():
    _clear()
    _ensure_lists()
    p = _create_problem("Calib Avg", ["CalibAvg"], list_slug="test-list")
    # Create 6 points: 3 solved tier0 with high conf, 3 solved tier4 with low conf, plus 1 unresolved high conf (should not affect avg but should affect correlation)
    for _ in range(3):
        _add_attempt(p, tier=0, outcome="solved", confidence=5, days_ago=0)
    for _ in range(3):
        _add_attempt(p, tier=4, outcome="solved", confidence=1, days_ago=0)
    _add_attempt(p, tier=0, outcome="unresolved", confidence=5, days_ago=0)  # should not be counted in avg but affects overall calibration
    resp = client.get("/stats/calibration?list=test-list")
    data = resp.json()
    # avg_confidence_when_tier01 should be high (solved only, 5)
    assert data["avg_confidence_when_tier01"] == 5.0 or data["avg_confidence_when_tier01"] > 4.5
    assert data["avg_confidence_when_tier34"] == 1.0
    # correlation should be positive (confidence vs quality) and not None (n>=5)
    assert data["correlation"] is not None
    assert data["correlation"] > 0.5, f"positive correlation expected {data['correlation']}"
    # total_points should be 7
    assert data["total_points"] == 7


def test_calibration_false_precision_avoided():
    _clear()
    _ensure_lists()
    p = _create_problem("Calib Few", ["CalibFew"], list_slug="test-list")
    _add_attempt(p, tier=0, outcome="solved", confidence=5, days_ago=0)
    _add_attempt(p, tier=4, outcome="solved", confidence=1, days_ago=0)
    resp = client.get("/stats/calibration?list=test-list")
    data = resp.json()
    # n=2 <5, correlation should be null to avoid false precision
    assert data["correlation"] is None, f"should be null for n<5, got {data['correlation']}"
    # n=4 also should be null
    _add_attempt(p, tier=0, outcome="solved", confidence=5, days_ago=0)
    _add_attempt(p, tier=4, outcome="solved", confidence=1, days_ago=0)
    resp = client.get("/stats/calibration?list=test-list")
    data = resp.json()
    assert data["correlation"] is None
    # n=5 should have correlation
    _add_attempt(p, tier=2, outcome="solved", confidence=3, days_ago=0)
    resp = client.get("/stats/calibration?list=test-list")
    data = resp.json()
    assert data["correlation"] is not None


def test_stats_list_filter_preserved():
    _clear()
    _ensure_lists()
    p_neet = _create_problem("Neet Prob", ["FilterPat"], list_slug="neetcode-150")
    p_test = _create_problem("Test Prob", ["FilterPat"], list_slug="test-list")
    _add_attempt(p_neet, tier=0, outcome="solved", confidence=5, days_ago=0)
    _add_attempt(p_test, tier=4, outcome="solved", confidence=1, days_ago=0)
    # Query neetcode-150 should only see Neet Prob (high mastery)
    resp_neet = client.get("/stats/patterns?list=neetcode-150")
    data_neet = {x["pattern"]: x for x in resp_neet.json()}
    assert "FilterPat" in data_neet
    # It should have 1 attempt, high mastery
    assert data_neet["FilterPat"]["total_attempts"] == 1
    assert data_neet["FilterPat"]["mastery_score"] > 0.8
    # Query test-list should see low mastery
    resp_test = client.get("/stats/patterns?list=test-list")
    data_test = {x["pattern"]: x for x in resp_test.json()}
    assert data_test["FilterPat"]["mastery_score"] < 0.2
    # Calibration filter
    resp_cal_neet = client.get("/stats/calibration?list=neetcode-150")
    assert resp_cal_neet.status_code == 200
    assert len(resp_cal_neet.json()["points"]) == 1
    resp_cal_test = client.get("/stats/calibration?list=test-list")
    assert len(resp_cal_test.json()["points"]) == 1
