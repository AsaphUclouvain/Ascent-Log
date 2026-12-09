from datetime import datetime
from enum import Enum
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field

from .problem import Mode, ProblemOut


class Outcome(str, Enum):
    solved = "solved"
    unresolved = "unresolved"
    gave_up = "gave_up"


class ThinkingEntry(BaseModel):
    timestamp: str
    note: str


class AttemptBase(BaseModel):
    problem_id: int
    mode: Mode
    intake_seconds: int = 0
    solve_seconds: int = 0
    tier_reached: int = Field(..., ge=0, le=4)
    debug_attempts_count: int = 0
    outcome: Outcome
    brute_force_notes: Optional[str] = None
    optimized_approach_notes: Optional[str] = None
    thinking_log: Optional[List[ThinkingEntry]] = []
    confidence_before: Optional[int] = Field(None, ge=1, le=5)
    code_submission: Optional[str] = None


class AttemptCreate(AttemptBase):
    attempted_at: Optional[datetime] = None


class AttemptUpdate(BaseModel):
    mode: Optional[Mode] = None
    intake_seconds: Optional[int] = None
    solve_seconds: Optional[int] = None
    tier_reached: Optional[int] = Field(None, ge=0, le=4)
    debug_attempts_count: Optional[int] = None
    outcome: Optional[Outcome] = None
    brute_force_notes: Optional[str] = None
    optimized_approach_notes: Optional[str] = None
    thinking_log: Optional[List[ThinkingEntry]] = None
    confidence_before: Optional[int] = Field(None, ge=1, le=5)
    code_submission: Optional[str] = None


class AttemptOut(AttemptBase):
    id: int
    problem_title: Optional[str] = None
    attempted_at: Optional[datetime] = None
    model_config = ConfigDict(from_attributes=True)


class ReviewResponse(BaseModel):
    problem: ProblemOut
    attempt: Optional[AttemptOut] = None
    attempt_count: int
    all_attempt_ids: List[int]


class MasteryOut(BaseModel):
    """Progress toward the redo stopping point for one problem."""
    problem_id: int
    attempts: int
    required: int
    done: int
    remaining: int
    mastered: bool
