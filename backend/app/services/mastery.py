"""Mastery: the stopping point for redos.

A problem is not redone forever. How much help you needed sets how many
*clean* redos (solved, Tier 0-1, i.e. without a hint) prove you own it:

  - first try solved clean (T0/T1)         -> 1 confirming clean redo
  - T2 (needed one hint sentence)          -> 2 clean redos
  - T3 (watched the approach video)        -> 3 clean redos
  - T4 (needed the full solution)          -> 3 clean redos
  - unresolved / gave up                   -> 3 clean redos

The requirement is anchored on the most recent attempt that was *not* clean:
if a redo needs help again, the count restarts from that attempt's tier.
Once clean redos after the anchor reach the requirement, the problem is
mastered: no new redo is scheduled and any pending one is closed.
"""

from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Iterable, Optional

REQUIRED_BY_TIER = {0: 1, 1: 1, 2: 2, 3: 3, 4: 3}
REQUIRED_WHEN_UNSOLVED = 3


def is_clean(outcome: Optional[str], tier: Optional[int]) -> bool:
    return outcome == "solved" and tier is not None and int(tier) <= 1


def required_for(outcome: Optional[str], tier: Optional[int]) -> int:
    if outcome != "solved":
        return REQUIRED_WHEN_UNSOLVED
    return REQUIRED_BY_TIER.get(int(tier or 0), 3)


@dataclass
class MasteryState:
    attempts: int
    required: int        # clean redos needed after the anchor attempt
    done: int            # clean redos completed after the anchor attempt
    mastered: bool

    @property
    def remaining(self) -> int:
        return max(0, self.required - self.done)

    def as_dict(self) -> dict:
        return {
            "attempts": self.attempts,
            "required": self.required,
            "done": self.done,
            "remaining": self.remaining,
            "mastered": self.mastered,
        }


def _sort_key(a):
    t = a.attempted_at
    if t is not None and t.tzinfo is None:
        t = t.replace(tzinfo=timezone.utc)  # SQLite returns naive UTC
    return (t is None, t or datetime.min.replace(tzinfo=timezone.utc), a.id or 0)


def clean_streak(attempts: Iterable) -> int:
    """How many clean solves (solved at T0-T1) in a row end the whole history.

    0 when the newest attempt was not clean. The redo scheduler uses it to
    space reviews out further each time you solve a problem cleanly again.
    """
    streak = 0
    for a in reversed(sorted(attempts, key=_sort_key)):
        if not is_clean(a.outcome, a.tier_reached):
            break
        streak += 1
    return streak


def compute_mastery(attempts: Iterable) -> MasteryState:
    """attempts: objects with .outcome, .tier_reached, .attempted_at, .id (any order)."""
    rows = sorted(attempts, key=_sort_key)
    if not rows:
        return MasteryState(attempts=0, required=0, done=0, mastered=False)

    anchor_idx = None
    for i in range(len(rows) - 1, -1, -1):
        if not is_clean(rows[i].outcome, rows[i].tier_reached):
            anchor_idx = i
            break

    if anchor_idx is None:
        # Every attempt was clean: the first one is the anchor, the rest are redos.
        required = REQUIRED_BY_TIER[0]
        done = len(rows) - 1
    else:
        anchor = rows[anchor_idx]
        required = required_for(anchor.outcome, anchor.tier_reached)
        done = len(rows) - 1 - anchor_idx

    return MasteryState(attempts=len(rows), required=required, done=done, mastered=done >= required)
