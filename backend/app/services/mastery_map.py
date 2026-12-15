"""Mastery map: where each pattern sits on six fixed rings.

Count. A pattern counts count = min(its problems, MAP_PROBLEM_CAP) problems.

Rings. Ring i (1..6) needs floor(count * MAP_RING_PERCENTAGES[i] / 100)
mastered problems: 5, 10, 20, 40, 80 and 100 percent of the count. A ring that
needs no more problems than the ring before it is skipped, so small patterns
have fewer rings: a 1-problem pattern has only ring 6 (1 problem), a
2-problem pattern has ring 5 (1) and ring 6 (2). Every pattern's last ring is
ring 6, so every pattern can reach the outer ring.

Rings passed. Only mastered problems (personal best, see services/mastery.py)
pass a ring: ring i is passed when at least its number of problems are
mastered. When a ring is passed you step into the next one, and the rings
behind you stay passed.

Position inside a ring. A mastered problem counts 1. A problem not mastered
yet counts its progress: credit = min(peak weight / MASTERY_THRESHOLD,
MAP_PARTIAL_CREDIT_CAP), so 60 of 80 counts 0.75, and even a peak above 80
without mastery counts at most 0.9. Toward the next ring, which still needs
k more mastered problems, the k unmastered problems with the most credit add
their credit. With ring 1 at 5 and ring 2 at 10, 7 mastered problems and one
more at 60 sit (7 - 5 + 0.75) / 5 = 0.55 of the way from ring 1 to ring 2.
Since every unmastered credit is below 1, the curve reaches a ring only when
enough problems are mastered, and since peaks and "mastered at some point"
never drop, the curve never moves inward on its own (decision 72).

Locked rings. The ring a pattern has passed is stored per user, list and
pattern. If the pattern later gains problems, a ring's target can grow past
what you have mastered; the passed ring stays passed, the curve stays on it,
and the next ring fills from there. The curve never moves inward.

Hover. The average of the problems' peak weights (untried problems count 0)
is shown as the raw mastery level. It never moves the curve.

All numbers live in core/mastery_config.py.
"""

from dataclasses import dataclass, field
from typing import List, Optional

from ..core.mastery_config import (
    MAP_PARTIAL_CREDIT_CAP,
    MAP_PROBLEM_CAP,
    MAP_RING_PERCENTAGES,
    MASTERY_THRESHOLD,
)

RING_COUNT = len(MAP_RING_PERCENTAGES)


@dataclass(frozen=True)
class Ring:
    index: int     # 1..RING_COUNT, the ring's place on the drawn map
    percent: int   # its percentage of the counted problems
    problems: int  # mastered problems it needs


def map_count(problem_count: int, cap: int = MAP_PROBLEM_CAP) -> int:
    return max(0, min(int(problem_count), int(cap)))


def rings_for(problem_count: int, cap: int = MAP_PROBLEM_CAP,
              percentages: Optional[List[int]] = None) -> List[Ring]:
    """The rings a pattern of problem_count problems has (skipped ones left out)."""
    pcts = percentages if percentages is not None else MAP_RING_PERCENTAGES
    count = map_count(problem_count, cap)
    rings: List[Ring] = []
    prev = 0
    for i, p in enumerate(pcts, start=1):
        need = (count * int(p)) // 100  # rounded down, in whole numbers
        if need > prev:
            rings.append(Ring(index=i, percent=int(p), problems=need))
            prev = need
    return rings


def partial_credit(peak_weight: float, threshold: float = MASTERY_THRESHOLD,
                   cap: float = MAP_PARTIAL_CREDIT_CAP) -> float:
    """What a problem not mastered yet counts on the map: its peak weight as a
    share of the mastery threshold, never above cap (always below 1)."""
    if threshold <= 0:
        return 0.0
    return max(0.0, min(float(peak_weight) / float(threshold), float(cap)))


def best_credit(unmastered_peaks: Optional[List[float]], slots: int) -> float:
    """Sum of the `slots` largest partial credits among problems not mastered."""
    if slots <= 0 or not unmastered_peaks:
        return 0.0
    credits = sorted((partial_credit(p) for p in unmastered_peaks), reverse=True)
    return sum(credits[:slots])


@dataclass
class MapPosition:
    problem_count: int
    count: int                 # min(problem_count, cap)
    mastered: int              # mastered problems counted (at most count)
    rings: List[Ring] = field(default_factory=list)
    ring_index: int = 0        # last ring passed (0 = none yet)
    next_ring: Optional[Ring] = None
    ring_fill: float = 0.0     # 0..1 through the next ring (1 only on the outer ring)
    level: float = 0.0         # 0..RING_COUNT, where the curve is drawn
    at_ceiling: bool = False   # the outer ring is reached
    progress: float = 0.0      # mastered + best partial credit, never below the passed ring (the list's bar)


def position(problem_count: int, mastered: int, locked_ring: int = 0,
             cap: int = MAP_PROBLEM_CAP,
             unmastered_peaks: Optional[List[float]] = None) -> MapPosition:
    """Where a pattern sits. locked_ring is the last ring it passed before
    (stored); the result never sits inside it. unmastered_peaks are the peak
    weights of the pattern's problems that were never mastered (untried ones
    can be left out: they add 0)."""
    rings = rings_for(problem_count, cap)
    count = map_count(problem_count, cap)
    m = max(0, min(int(mastered), count))

    passed = max([r.index for r in rings if r.problems <= m], default=0)
    base = max(passed, max(0, min(int(locked_ring), RING_COUNT)))
    base_need = max([r.problems for r in rings if r.index <= base], default=0)
    nxt = next((r for r in rings if r.index > base), None)

    # The list's bar: every problem's credit over the whole count, and never
    # below what the last passed ring needed (passed rings stay passed).
    progress = max(m + best_credit(unmastered_peaks, count - m), float(base_need))

    if nxt is None:
        # Outer ring passed (or no problems at all).
        at_ceiling = base == RING_COUNT
        return MapPosition(problem_count, count, m, rings, base, None,
                           1.0 if at_ceiling else 0.0, float(base), at_ceiling,
                           float(count) if at_ceiling else progress)

    span = nxt.problems - base_need
    # Only the problems the next ring still needs can bring it closer.
    effective = m + best_credit(unmastered_peaks, nxt.problems - m)
    fill = (effective - base_need) / span if span > 0 else 0.0
    fill = max(0.0, min(1.0, fill))
    level = base + fill * (nxt.index - base)
    return MapPosition(problem_count, count, m, rings, base, nxt, fill, level, False, progress)


def average_peak_weight(peaks: List[float], problem_count: int) -> float:
    """Mean of the problems' peak weights; untried problems count 0."""
    n = max(int(problem_count), len(peaks))
    if n == 0:
        return 0.0
    return sum(max(0.0, float(p)) for p in peaks) / n
