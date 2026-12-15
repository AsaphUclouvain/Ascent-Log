from datetime import date, datetime
from typing import Dict, List, Optional

from pydantic import BaseModel


class MapRing(BaseModel):
    index: int     # 1..6, the ring's place on the drawn map
    percent: int   # its percentage of the counted problems
    problems: int  # mastered problems it needs


class PatternStat(BaseModel):
    pattern: str
    total_attempts: int
    tier_0_1_rate: float
    avg_intake_seconds: Optional[float] = None
    avg_solve_seconds: Optional[float] = None
    last_attempted_at: Optional[datetime] = None
    decay_score: Optional[float] = None
    mastery_score: Optional[float] = None
    weighted_evidence: Optional[float] = None
    solved_rate: Optional[float] = None
    map_score: Optional[float] = None
    is_low_confidence: Optional[bool] = None
    confidence_note: Optional[str] = None
    days_since_last: Optional[int] = None
    # --- mastery map (services/mastery_map.py) ---
    problem_count: int = 0          # problems in the pattern (this list)
    map_count: int = 0              # min(problem_count, cap)
    mastered_count: int = 0         # mastered problems counted on the map
    avg_peak_weight: float = 0.0    # hover only: mean of peak weights, untried = 0
    rings: List[MapRing] = []       # the pattern's rings (skipped ones left out)
    ring_index: int = 0             # last ring passed (0 = none)
    next_ring: Optional[MapRing] = None
    ring_fill: float = 0.0          # 0..1 through next_ring
    map_level: float = 0.0          # 0..ring_count, where the curve is drawn
    map_progress: float = 0.0       # mastered + best partial credit, never below the passed ring (the list's bar), 0..map_count
    ring_count: int = 6
    at_ceiling: bool = False


class ActivityDay(BaseModel):
    day: date
    attempts: int
    solved: int


class ActivityOut(BaseModel):
    """Logged attempts per day for one range, in the user's time zone
    (services/activity.py). `days` lists active days only."""

    start: date
    end: date
    tz: str
    days: List[ActivityDay]
    total_attempts: int
    active_days: int
    solved_attempts: int
    problems_solved: int
    solved_by_difficulty: Dict[str, int]
    # Problems of each difficulty the user can work through (their catalogue):
    # what a full Solved bar means, as on LeetCode's profile (decision 81).
    total_by_difficulty: Dict[str, int] = {}
    tiers: List[int]                # solved attempts reached at T0..T4
    unresolved: int                 # unresolved + gave up
    first_day: Optional[date] = None  # the user's first logged day ever, for the year picker


class StreakOut(BaseModel):
    """The practice streak in the user's time zone (services/streak.py): days with
    a logged attempt (any outcome) or a session started."""

    current: int
    best: int
    today_counted: bool
    last_day: Optional[date] = None


class CalibrationPoint(BaseModel):
    attempt_id: int
    problem_id: int
    problem_title: Optional[str] = None
    confidence_before: int
    tier_reached: int
    outcome: str
    attempted_at: Optional[datetime] = None


class CalibrationStats(BaseModel):
    points: List[CalibrationPoint]
    correlation: Optional[float] = None
    avg_confidence_when_tier01: Optional[float] = None
    avg_confidence_when_tier34: Optional[float] = None
    mean_abs_error: Optional[float] = None
    well_calibrated_rate: Optional[float] = None
    overconfidence_rate: Optional[float] = None
    underconfidence_rate: Optional[float] = None
    total_points: Optional[int] = None
    explanation: Optional[str] = None
