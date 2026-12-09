"""Mastery map: where each pattern sits on six fixed rings.

Count. A pattern counts count = min(its problems, MAP_PROBLEM_CAP) problems.

Rings. Ring i (1..6) needs floor(count * MAP_RING_PERCENTAGES[i] / 100)
mastered problems: 5, 10, 20, 40, 80 and 100 percent of the count. A ring that
needs no more problems than the ring before it is skipped, so small patterns
have fewer rings: a 1-problem pattern has only ring 6 (1 problem), a
2-problem pattern has ring 5 (1) and ring 6 (2). Every pattern's last ring is
ring 6, so every pattern can reach the outer ring.

Position. A problem counts as 1 once it has been mastered (personal best, see
services/mastery.py), else 0. Inside the ring you are working on, the curve
moves in even steps: with ring 1 at 5 problems and ring 2 at 10, mastering
problem 7 puts you 2/5 of the way from ring 1 to ring 2. When a ring is full
you step into the next one, and the rings behind you stay passed.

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

from ..core.mastery_config import MAP_PROBLEM_CAP, MAP_RING_PERCENTAGES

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


@dataclass
class MapPosition:
    problem_count: int
    count: int                 # min(problem_count, cap)
    mastered: int              # mastered problems counted (at most count)
    rings: List[Ring] = field(default_factory=list)
    ring_index: int = 0        # last ring passed (0 = none yet)
    next_ring: Optional[Ring] = None
    ring_fill: float = 0.0     # 0..1 through the next ring
    level: float = 0.0         # 0..RING_COUNT, where the curve is drawn
    at_ceiling: bool = False   # the outer ring is reached


def position(problem_count: int, mastered: int, locked_ring: int = 0,
             cap: int = MAP_PROBLEM_CAP) -> MapPosition:
    """Where a pattern sits. locked_ring is the last ring it passed before
    (stored); the result never sits inside it."""
    rings = rings_for(problem_count, cap)
    count = map_count(problem_count, cap)
    m = max(0, min(int(mastered), count))

    passed = max([r.index for r in rings if r.problems <= m], default=0)
    base = max(passed, max(0, min(int(locked_ring), RING_COUNT)))
    base_need = max([r.problems for r in rings if r.index <= base], default=0)
    nxt = next((r for r in rings if r.index > base), None)

    if nxt is None:
        # Outer ring passed (or no problems at all).
        at_ceiling = base == RING_COUNT
        return MapPosition(problem_count, count, m, rings, base, None,
                           1.0 if at_ceiling else 0.0, float(base), at_ceiling)

    span = nxt.problems - base_need
    fill = (m - base_need) / span if span > 0 else 0.0
    fill = max(0.0, min(1.0, fill))
    level = base + fill * (nxt.index - base)
    return MapPosition(problem_count, count, m, rings, base, nxt, fill, level, False)


def average_peak_weight(peaks: List[float], problem_count: int) -> float:
    """Mean of the problems' peak weights; untried problems count 0."""
    n = max(int(problem_count), len(peaks))
    if n == 0:
        return 0.0
    return sum(max(0.0, float(p)) for p in peaks) / n
