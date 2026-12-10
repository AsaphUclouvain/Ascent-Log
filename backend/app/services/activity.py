"""Activity for the home dashboard: logged attempts per day, and what they add up to.

Days are the user's own calendar days: an attempt at 00:30 in Brussels belongs to
that Brussels day, not to the UTC day before it. The caller passes the time zone.
Only logged problem attempts count; toolbox practice stays out, as it does for
mastery (DECISIONS 37).
"""

from __future__ import annotations

from collections import Counter, defaultdict
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta, timezone
from typing import Iterable, Optional
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

DIFFICULTIES = ("Easy", "Medium", "Hard")
TIER_COUNT = 5  # T0..T4
MAX_RANGE_DAYS = 400  # a year view plus padding; longer ranges are refused


def resolve_zone(name: Optional[str]) -> ZoneInfo:
    """The user's time zone, or UTC when it is missing or unknown."""
    if name:
        try:
            return ZoneInfo(name)
        except (ZoneInfoNotFoundError, ValueError):
            pass
    return ZoneInfo("UTC")


def local_day(moment: datetime, zone: ZoneInfo) -> date:
    """The calendar day of a stored moment in the user's zone. SQLite returns
    naive datetimes; they were stored as UTC."""
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=timezone.utc)
    return moment.astimezone(zone).date()


def utc_bounds(start: date, end: date, zone: ZoneInfo) -> tuple[datetime, datetime]:
    """The UTC moments that open `start` and close `end` in the user's zone,
    for the database filter."""
    lo = datetime.combine(start, datetime.min.time(), zone).astimezone(timezone.utc)
    hi = datetime.combine(end + timedelta(days=1), datetime.min.time(), zone).astimezone(timezone.utc)
    return lo, hi


@dataclass
class AttemptFact:
    """What the dashboard needs from one attempt."""

    attempted_at: datetime
    problem_id: int
    outcome: str
    tier: int
    difficulty: Optional[str]


@dataclass
class ActivitySummary:
    days: list[dict] = field(default_factory=list)
    total_attempts: int = 0
    active_days: int = 0
    solved_attempts: int = 0
    problems_solved: int = 0
    solved_by_difficulty: dict = field(default_factory=dict)
    tiers: list[int] = field(default_factory=lambda: [0] * TIER_COUNT)
    unresolved: int = 0


def summarize(facts: Iterable[AttemptFact], start: date, end: date, zone: ZoneInfo) -> ActivitySummary:
    """Per-day counts (active days only) and totals for start..end inclusive.

    - `solved_by_difficulty`: distinct problems with a solved attempt in the range.
    - `tiers`: solved attempts by the tier they reached; `unresolved` counts
      unresolved and given-up attempts, which have no meaningful tier.
    """
    per_day: dict[date, Counter] = defaultdict(Counter)
    solved_problems: dict[int, Optional[str]] = {}
    out = ActivitySummary()

    for f in facts:
        day = local_day(f.attempted_at, zone)
        if day < start or day > end:
            continue
        out.total_attempts += 1
        per_day[day]["attempts"] += 1
        if f.outcome == "solved":
            out.solved_attempts += 1
            per_day[day]["solved"] += 1
            solved_problems[f.problem_id] = f.difficulty
            if 0 <= f.tier < TIER_COUNT:
                out.tiers[f.tier] += 1
        else:
            out.unresolved += 1

    out.days = [
        {"day": d, "attempts": c["attempts"], "solved": c["solved"]}
        for d, c in sorted(per_day.items())
    ]
    out.active_days = len(per_day)
    out.problems_solved = len(solved_problems)
    by_diff = Counter(solved_problems.values())
    out.solved_by_difficulty = {d: by_diff.get(d, 0) for d in DIFFICULTIES}
    return out
