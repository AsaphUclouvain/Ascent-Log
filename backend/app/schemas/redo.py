from datetime import date, datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field

from .attempt import AttemptOut
from .problem import ProblemOut


class RedoOut(BaseModel):
    id: int
    attempt_id: int
    due_date: date
    completed_at: Optional[datetime] = None
    tier_at_creation: Optional[int] = None
    status: Optional[str] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None
    last_reviewed_at: Optional[datetime] = None
    snoozed_count: Optional[int] = None
    reason: Optional[str] = None
    problem_id: Optional[int] = None
    problem_title: Optional[str] = None
    difficulty: Optional[str] = None
    patterns: Optional[List[str]] = None
    # The problem's mastery weight (0-100); mastered at 80.
    mastery_weight: Optional[float] = None
    # Whether the problem is mastered now: a weight of 80 alone is not mastery.
    mastered: Optional[bool] = None
    # Snoozes still allowed on this problem (null for closed rows).
    snoozes_left: Optional[int] = None
    model_config = ConfigDict(from_attributes=True)


class RedoQueueItem(BaseModel):
    id: int
    attempt_id: int
    due_date: date
    completed_at: Optional[datetime]
    tier_at_creation: Optional[int]
    status: Optional[str] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None
    last_reviewed_at: Optional[datetime] = None
    snoozed_count: Optional[int] = None
    reason: Optional[str] = None
    problem: Optional[ProblemOut] = None
    attempt: Optional[AttemptOut] = None


class SnoozeRequest(BaseModel):
    days: int = Field(..., ge=1, le=14, description="Days to snooze; capped by tier server-side")
    reason: Optional[str] = Field(None, max_length=500, description="Intentional reason for snoozing")
