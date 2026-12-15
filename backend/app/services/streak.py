"""The practice streak: consecutive days on which the user worked on a problem.

A day counts when the user logged an attempt that day (any outcome: solved,
unresolved or gave up) or started work in a session (models.PracticeDay), on the
user's own calendar. Solving is not required, and there is no minimum time.

Today not counted yet does not break the streak: until the day is over, the
current streak is the run that ends yesterday.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta
from typing import Iterable, Optional

ONE_DAY = timedelta(days=1)


@dataclass
class Streak:
    current: int = 0
    best: int = 0
    today_counted: bool = False
    last_day: Optional[date] = None


def compute_streak(days: Iterable[date], today: date) -> Streak:
    """Current and best runs of consecutive days. Days after `today` (a clock
    ahead of the user's) are ignored."""
    active = sorted({d for d in days if d <= today})
    if not active:
        return Streak()

    best = run = 1
    for prev, day in zip(active, active[1:]):
        run = run + 1 if day - prev == ONE_DAY else 1
        best = max(best, run)

    last = active[-1]
    # `run` is now the run that ends on the last active day.
    current = run if last >= today - ONE_DAY else 0
    return Streak(current=current, best=best, today_counted=last == today, last_day=last)
