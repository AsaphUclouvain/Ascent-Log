"""Mastery: a weight from 0 to 100 per problem, and the stopping point for redos.

Every logged attempt moves the problem's weight. The whole history counts, in
order, so a relapse after an earlier solve is not treated like a first failure.

  new_weight = old_weight + r * n * gap_bonus

  r          the step for the help you needed (STEP_BY_TIER):
               Unaided 60, Pattern only 45, One hint 30, Approach video 15,
               Full solution 10. An attempt you did not solve earns no step.
  n          the room left: 1 - old_weight / 100. Steps shrink as the weight
             climbs, and the weight converges toward 100 without reaching it.
  gap_bonus  only for a good solve (solved without the video or the solution)
             that came after its redo was due: 1 + 0.03 per day late, at most
             1.2 (so one late unaided solve after a full solution, 10 -> 74.8,
             can't master a problem on its own). Waiting is never rewarded on a weak outcome.

Relapse: needing the video or the full solution after an earlier solve uses
the same formula. It adds only its small step, so progress is kept, not reset,
and the problem is no longer mastered (see below). E.g. full, full, unaided
gives 10, 19, 67.6; a full solution next gives 70.84. There is no extra
percentage drop: the user's approved traces don't have one.

Mastered: the weight is at least 80 AND the latest attempt was a good solve
(Unaided, Pattern only or One hint). Needing the video or the full solution
never triggers mastery, however high the weight. A mastered problem gets no
new redo and any pending one is closed. Two unaided solves in a row reach it
(60, then 84).

Confidence is not used here. It only feeds the calibration insights.

For the mastery map, two personal bests come out of the same history:
  peak_weight    the highest weight the problem ever reached.
  ever_mastered  the problem was mastered after some attempt.
Neither ever goes down, so a later relapse or a future reset never pulls the
map back. All the numbers live in core/mastery_config.py.
"""

from dataclasses import dataclass
from datetime import date, datetime, timezone
from typing import Iterable, List, Optional

from .activity import local_day, resolve_zone
from ..core.mastery_config import (  # noqa: F401  (re-exported for callers)
    GAP_BONUS_MAX,
    GAP_BONUS_PER_DAY,
    MASTERY_THRESHOLD,
    STEP_BY_TIER,
)


def is_clean(outcome: Optional[str], tier: Optional[int]) -> bool:
    """Solved at T0-T1 (Unaided or Pattern only). Used for redo spacing."""
    return outcome == "solved" and tier is not None and int(tier) <= 1


def is_good(outcome: Optional[str], tier: Optional[int]) -> bool:
    """Solved without the video or the full solution (T0-T2)."""
    return outcome == "solved" and tier is not None and int(tier) <= 2


def step_for(outcome: Optional[str], tier: Optional[int]) -> float:
    if outcome != "solved":
        return 0.0
    return STEP_BY_TIER.get(int(tier if tier is not None else 4), STEP_BY_TIER[4])


def gap_bonus(days_late: int) -> float:
    if days_late <= 0:
        return 1.0
    return min(GAP_BONUS_MAX, 1.0 + GAP_BONUS_PER_DAY * days_late)


def next_weight(
    old: float,
    outcome: Optional[str],
    tier: Optional[int],
    days_late: int = 0,
) -> float:
    """One attempt's effect on the weight (see the module docstring)."""
    old = max(0.0, min(100.0, float(old)))
    r = step_for(outcome, tier)
    if is_good(outcome, tier):
        r *= gap_bonus(days_late)
    n = 1.0 - old / 100.0
    return min(100.0, old + r * n)


@dataclass
class MasteryState:
    attempts: int
    weight: float
    mastered: bool
    weight_before: float = 0.0     # weight before the newest attempt
    mastered_before: bool = False  # mastered before the newest attempt
    peak_weight: float = 0.0       # personal best: highest weight ever reached
    ever_mastered: bool = False    # personal best: mastered at some point

    @property
    def just_mastered(self) -> bool:
        return self.mastered and not self.mastered_before

    def as_dict(self) -> dict:
        return {
            "attempts": self.attempts,
            "weight": round(self.weight, 1),
            "threshold": MASTERY_THRESHOLD,
            "mastered": self.mastered,
        }


def _aware(t):
    if t is not None and isinstance(t, datetime) and t.tzinfo is None:
        return t.replace(tzinfo=timezone.utc)  # SQLite returns naive UTC
    return t


def _sort_key(a):
    t = _aware(a.attempted_at)
    return (t is None, t or datetime.min.replace(tzinfo=timezone.utc), a.id or 0)


def attempt_day(a) -> Optional[date]:
    """The attempt's calendar day in the time zone it was logged in (UTC for
    older attempts without one). Redo dates are counted from this day, so the
    late bonus compares like with like (decision 75)."""
    t = a.attempted_at
    if isinstance(t, datetime):
        return local_day(t, resolve_zone(getattr(a, "time_zone", None)))
    return t


def _closed_before(rs, moment) -> bool:
    """The redo was ticked off with "Mark done" before this moment (or at all,
    when the attempt has no moment to compare with)."""
    done = _aware(getattr(rs, "completed_at", None))
    if not isinstance(done, datetime):
        return False
    return not isinstance(moment, datetime) or done <= moment


def _due_before(rows: List, i: int) -> Optional[date]:
    """The redo that attempt i was answering: the earliest redo scheduled by an
    earlier attempt that fell after the previous attempt's day and was still
    open when attempt i was logged. A redo closed with "Mark done" is over: a
    later solve isn't late for it, which is what the session page previews
    (it only sees open redos, through GET /attempts/lock). Decision 74."""
    if i == 0:
        return None
    prev_day = attempt_day(rows[i - 1])
    moment = _aware(rows[i].attempted_at)
    dues = []
    for a in rows[:i]:
        for rs in getattr(a, "redo_schedules", None) or []:
            d = getattr(rs, "due_date", None)
            if d is None or (prev_day is not None and d <= prev_day):
                continue
            if _closed_before(rs, moment):
                continue
            dues.append(d)
    return min(dues) if dues else None


def clean_streak(attempts: Iterable) -> int:
    """How many clean solves (solved at T0-T1) in a row end the whole history."""
    streak = 0
    for a in reversed(sorted(attempts, key=_sort_key)):
        if not is_clean(a.outcome, a.tier_reached):
            break
        streak += 1
    return streak


def compute_mastery(attempts: Iterable) -> MasteryState:
    """attempts: objects with .outcome, .tier_reached, .attempted_at, .id, and
    optionally .redo_schedules (for the gap bonus), in any order."""
    rows = sorted(attempts, key=_sort_key)
    weight = 0.0
    before = 0.0
    mastered = False
    mastered_before = False
    peak = 0.0
    ever = False
    for i, a in enumerate(rows):
        days_late = 0
        due = _due_before(rows, i)
        day = attempt_day(a)
        if due is not None and day is not None:
            days_late = (day - due).days
        before = weight
        mastered_before = mastered
        weight = next_weight(weight, a.outcome, a.tier_reached, days_late)
        mastered = weight >= MASTERY_THRESHOLD and is_good(a.outcome, a.tier_reached)
        peak = max(peak, weight)
        ever = ever or mastered
    return MasteryState(
        attempts=len(rows),
        weight=weight,
        mastered=mastered,
        weight_before=before,
        mastered_before=mastered_before,
        peak_weight=peak,
        ever_mastered=ever,
    )
