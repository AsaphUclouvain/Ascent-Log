"""Mastery map: rings, position, locked rings and the hover average."""
import random

import pytest

from app.core import mastery_config as cfg
from app.services.mastery import compute_mastery
from app.services.mastery_map import (
    RING_COUNT,
    average_peak_weight,
    best_credit,
    map_count,
    partial_credit,
    position,
    rings_for,
)
from tests.conftest import TestingSessionLocal, client, models
from tests.test_stats import _add_attempt, _create_problem


def _needs(n):
    return [(r.index, r.problems) for r in rings_for(n)]


# --- config ------------------------------------------------------------------

def test_config_values():
    assert cfg.MAP_PROBLEM_CAP == 100
    assert cfg.MAP_RING_PERCENTAGES == [5, 10, 20, 40, 80, 100]
    assert RING_COUNT == 6


def test_count_is_capped_at_config_value():
    assert map_count(7) == 7
    assert map_count(100) == 100
    assert map_count(350) == 100
    assert map_count(350, cap=40) == 40


# --- rings and rounding down ---------------------------------------------------

@pytest.mark.parametrize("n, expected", [
    (0, []),
    (1, [(6, 1)]),                                   # jumps straight to the top
    (2, [(5, 1), (6, 2)]),
    (3, [(4, 1), (5, 2), (6, 3)]),
    (5, [(3, 1), (4, 2), (5, 4), (6, 5)]),
    (10, [(2, 1), (3, 2), (4, 4), (5, 8), (6, 10)]),
    (20, [(1, 1), (2, 2), (3, 4), (4, 8), (5, 16), (6, 20)]),
    (100, [(1, 5), (2, 10), (3, 20), (4, 40), (5, 80), (6, 100)]),
    (300, [(1, 5), (2, 10), (3, 20), (4, 40), (5, 80), (6, 100)]),  # capped
])
def test_rings_round_down_and_skip(n, expected):
    assert _needs(n) == expected


@pytest.mark.parametrize("n", range(1, 400))
def test_rings_strictly_grow_and_end_at_outer_ring(n):
    rs = rings_for(n)
    needs = [r.problems for r in rs]
    assert needs == sorted(set(needs))           # strictly increasing
    assert rs[-1].index == RING_COUNT            # every pattern can reach the outer ring
    assert rs[-1].problems == min(n, 100)


# --- position --------------------------------------------------------------------

def test_one_problem_pattern():
    assert position(1, 0).level == 0
    p = position(1, 1)
    assert p.level == 6 and p.at_ceiling and p.ring_index == 6


def test_even_steps_inside_a_ring_100_problems():
    # Ring 1 = 5, ring 2 = 10: problem 7 is 2/5 of the way from ring 1 to ring 2.
    p = position(100, 7)
    assert p.ring_index == 1 and p.next_ring.index == 2
    assert p.ring_fill == pytest.approx(0.4)
    assert p.level == pytest.approx(1.4)
    # One of five in the first ring fills 20%.
    assert position(100, 1).ring_fill == pytest.approx(0.2)
    assert position(100, 5).level == 1
    assert position(100, 100).at_ceiling


def test_skipped_rings_are_crossed_in_one_span():
    # 2 problems: rings 5 (1) and 6 (2). The first solve lands on ring 5.
    assert position(2, 1).level == 5
    # 3 problems: rings 1-3 round down to 0 and are skipped; one solve lands on ring 4.
    assert position(3, 1).level == 4
    # 10 problems: ring 1 is skipped; one solve lands on ring 2, two on ring 3.
    assert position(10, 1).level == 2
    assert position(10, 2).level == 3


def test_mastered_count_is_capped():
    p = position(300, 150)
    assert p.mastered == 100 and p.at_ceiling


@pytest.mark.parametrize("n", [1, 2, 3, 7, 10, 23, 64, 100, 250])
def test_curve_never_moves_inward_as_problems_are_mastered(n):
    levels = [position(n, m).level for m in range(0, min(n, 100) + 1)]
    assert levels == sorted(levels)
    assert levels[0] == 0 and levels[-1] == RING_COUNT


def test_locked_ring_survives_new_problems():
    # 10 problems, 2 mastered: ring 3 passed.
    before = position(10, 2)
    assert before.ring_index == 3
    # The pattern grows to 40: ring 3 would now need 8. It stays passed.
    after = position(40, 2, locked_ring=before.ring_index)
    assert after.ring_index == 3
    assert after.level == 3 and after.ring_fill == 0
    assert after.next_ring.index == 4 and after.next_ring.problems == 16
    # Mastering more fills ring 4 from ring 3's new target (8).
    assert position(40, 12, locked_ring=3).ring_fill == pytest.approx(0.5)


def test_random_growth_never_drops_below_a_passed_ring():
    """Mastering only moves the curve outward. When the pattern gains problems,
    the curve can lose part of its fill inside the current ring, but never
    falls back behind a ring it passed."""
    rnd = random.Random(7)
    for _ in range(300):
        n, m, locked, level = rnd.randint(1, 20), 0, 0, 0.0
        for _ in range(30):
            grew = rnd.random() < 0.3
            if grew:
                n += rnd.randint(1, 15)
            elif m < n:
                m += 1
            p = position(n, m, locked)
            assert p.ring_index >= locked
            assert p.level >= locked
            if not grew:
                assert p.level >= level - 1e-9
            level, locked = p.level, p.ring_index


# --- hover average and personal bests -------------------------------------------

def test_average_uses_peak_weights_untried_count_zero():
    assert average_peak_weight([84.0, 60.0], 4) == pytest.approx(36.0)
    assert average_peak_weight([], 0) == 0


class _A:
    def __init__(self, i, outcome, tier):
        from datetime import datetime, timedelta, timezone
        self.id = i
        self.outcome = outcome
        self.tier_reached = tier
        self.attempted_at = datetime(2026, 1, 1, tzinfo=timezone.utc) + timedelta(days=i)
        self.redo_schedules = []


def test_ever_mastered_and_peak_survive_a_relapse():
    st = compute_mastery([_A(1, "solved", 0), _A(2, "solved", 0), _A(3, "solved", 4)])
    assert st.mastered is False          # latest attempt needed the solution
    assert st.ever_mastered is True      # the map still counts it
    assert st.peak_weight >= 84.0


# --- endpoint --------------------------------------------------------------------

def _wipe():
    db = TestingSessionLocal()
    try:
        db.query(models.PatternMapProgress).delete()
        db.query(models.RedoSchedule).delete()
        db.query(models.Attempt).delete()
        db.query(models.GroupMembership).delete()
        db.query(models.Problem).delete()
        db.commit()
    finally:
        db.close()


def _pattern(rows, name):
    return next(r for r in rows if r["pattern"] == name)


def test_endpoint_map_fields_and_lock():
    _wipe()
    ids = [_create_problem(f"Map Problem {i}", ["Map Pattern"], list_slug="map-list") for i in range(10)]
    # Problem 0 mastered (two unaided solves), problem 1 at 60, the rest untried.
    _add_attempt(ids[0], 0, days_ago=20)
    _add_attempt(ids[0], 0, days_ago=1)
    _add_attempt(ids[1], 0, days_ago=1)
    r = client.get("/stats/patterns?group=map-list")
    assert r.status_code == 200, r.text
    p = _pattern(r.json(), "Map Pattern")
    assert p["problem_count"] == 10 and p["map_count"] == 10
    assert p["mastered_count"] == 1
    assert p["avg_peak_weight"] == pytest.approx(14.4)   # (84 + 60) / 10
    assert [x["index"] for x in p["rings"]] == [2, 3, 4, 5, 6]
    # Problem 1 (60, not mastered) moves the curve 0.75 of the way to ring 3.
    assert p["ring_index"] == 2 and p["map_level"] == pytest.approx(2.75)
    assert p["map_progress"] == pytest.approx(1.75)

    # Master problem 1 too: ring 3 (2 problems) is passed and stored.
    _add_attempt(ids[1], 0, days_ago=0)
    p = _pattern(client.get("/stats/patterns?group=map-list").json(), "Map Pattern")
    assert p["ring_index"] == 3 and p["map_level"] == 3

    # The pattern grows to 30 problems: ring 3 now needs 6, but stays passed.
    for i in range(10, 30):
        _create_problem(f"Map Problem {i}", ["Map Pattern"], list_slug="map-list")
    p = _pattern(client.get("/stats/patterns?group=map-list").json(), "Map Pattern")
    assert p["problem_count"] == 30
    assert p["ring_index"] == 3 and p["map_level"] == 3
    assert p["next_ring"]["index"] == 4


# --- partial credit inside a ring (decision 72) ------------------------------------

def test_partial_credit_is_peak_over_threshold_capped_below_one():
    assert cfg.MAP_PARTIAL_CREDIT_CAP == 0.9
    assert partial_credit(0) == 0
    assert partial_credit(10) == pytest.approx(0.125)
    assert partial_credit(60) == pytest.approx(0.75)
    assert partial_credit(72) == pytest.approx(0.9)
    assert partial_credit(98.5) == pytest.approx(0.9)   # 40 full solutions, still not mastered
    assert best_credit([10, 60, 45], 2) == pytest.approx(0.75 + 45 / 80)
    assert best_credit([60], 0) == 0


def test_first_partial_solve_moves_the_curve():
    # 100 problems, nothing mastered: one unaided solve (60) = 0.75 of ring 1's 5.
    p = position(100, 0, unmastered_peaks=[60])
    assert p.ring_index == 0
    assert p.ring_fill == pytest.approx(0.15)
    assert p.level == pytest.approx(0.15)
    assert p.progress == pytest.approx(0.75)
    # A full-solution solve (10) moves it a little.
    assert position(100, 0, unmastered_peaks=[10]).level == pytest.approx(0.025)


def test_example_from_the_docstring():
    p = position(100, 7, unmastered_peaks=[60])
    assert p.ring_index == 1 and p.ring_fill == pytest.approx(0.55)


def test_only_the_problems_the_next_ring_needs_count():
    # 10 problems, ring 2 = 1 problem: three problems at 60 still only fill 0.75 of it.
    p = position(10, 0, unmastered_peaks=[60, 60, 60])
    assert p.next_ring.index == 2 and p.ring_fill == pytest.approx(0.75)
    assert p.level == pytest.approx(1.5)
    # The bar counts all of them over the whole count.
    assert p.progress == pytest.approx(2.25)


def test_partial_credit_never_passes_a_ring():
    # Every unmastered problem at its cap: the curve stays short of the ring.
    for n in [1, 2, 3, 10, 20, 100, 250]:
        count = min(n, 100)
        p = position(n, 0, unmastered_peaks=[99.9] * count)
        assert p.ring_index == 0 and p.ring_fill < 1 and not p.at_ceiling
        assert p.level < p.next_ring.index
        assert p.progress < count


def test_one_problem_pattern_partial_then_mastered():
    assert position(1, 0, unmastered_peaks=[60]).level == pytest.approx(0.75 * 6)
    assert position(1, 0, unmastered_peaks=[84]).level == pytest.approx(0.9 * 6)
    assert position(1, 1).level == 6


def _simulate(n, rng):
    """Random history on an n-problem pattern: peaks only rise, mastery only turns on."""
    peaks = [0.0] * n
    mastered = [False] * n
    seq = []
    for _ in range(6 * n + 20):
        i = rng.randrange(n)
        if mastered[i]:
            continue
        peaks[i] = min(100.0, peaks[i] + rng.choice([0, 5, 10, 15, 30, 45, 60]))
        if peaks[i] >= 80 and rng.random() < 0.6:
            mastered[i] = True
        m = sum(mastered)
        un = [p for p, ok in zip(peaks, mastered) if not ok]
        seq.append((m, position(n, m, unmastered_peaks=un)))
    return seq


@pytest.mark.parametrize("n", [1, 2, 3, 5, 10, 23, 64, 100, 130])
def test_curve_and_bar_never_move_inward_and_rings_need_mastery(n):
    rng = random.Random(n)
    for _ in range(5):
        prev_level = prev_progress = -1.0
        for m, p in _simulate(n, rng):
            assert p.level >= prev_level - 1e-9
            assert p.progress >= prev_progress - 1e-9
            prev_level, prev_progress = p.level, p.progress
            # The ring index and every reached ring come from mastered problems only.
            assert p.ring_index == max([r.index for r in p.rings if r.problems <= m], default=0)
            if p.next_ring is not None:
                assert p.level < p.next_ring.index


def test_locked_ring_with_partial_credit_stays_on_the_locked_ring():
    # 10 problems, 2 mastered: ring 3 locked. It grows to 40 (ring 3 now needs 8).
    p = position(40, 2, locked_ring=3, unmastered_peaks=[60, 60])
    assert p.ring_index == 3 and p.level == 3   # 2 + 1.5 is still below 8
    # The list's bar is floored at the locked ring here, not in the app.
    assert p.progress == 8
    # Above the floor, partial credit moves it again.
    assert position(40, 7, locked_ring=3, unmastered_peaks=[60, 60]).progress == pytest.approx(8.5)


def test_map_all_is_my_catalogue_without_sql_or_other_users_entries():
    """D82: "All" on the map counts the user's catalogue: shared groups and
    their own entries, minus SQL problems (no patterns). All SQL and Manual
    entries aren't map filters."""
    _wipe()
    mine = _create_problem("Map all mine", ["Stack"], list_slug="neetcode-150")
    sql = _create_problem("Map all sql", ["SQL"], list_slug="all-sql")
    stray = _create_problem("Map all stray", ["Stack"], list_slug="nowhere")
    db = TestingSessionLocal()
    try:   # "nowhere" stands for another user's entries: drop its shared membership
        db.query(models.GroupMembership).filter(models.GroupMembership.problem_id == stray).delete()
        db.commit()
    finally:
        db.close()
    _add_attempt(mine, 0, days_ago=1)
    rows = client.get("/stats/patterns?group=all").json()
    names = {r["pattern"] for r in rows}
    assert "SQL" not in names
    stack = _pattern(rows, "Stack")
    assert stack["problem_count"] == 1         # the stray problem isn't counted
    for slug in ("all-sql", "manual-entries"):
        assert client.get(f"/stats/patterns?group={slug}").status_code == 422
