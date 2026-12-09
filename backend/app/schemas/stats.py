from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel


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
