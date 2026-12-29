from datetime import date, datetime
from enum import Enum
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

from ..core.mastery_config import WRONG_TRIES_CAP
from ..services.code_links import MAX_LINES_PER_LINK, MAX_LINKS, MAX_RANGES_PER_LINK
from .problem import Mode, ProblemOut


class Outcome(str, Enum):
    solved = "solved"
    unresolved = "unresolved"
    gave_up = "gave_up"


MAX_NOTES_LEN = 100_000
MAX_CODE_LEN = 200_000
MAX_THINKING_ENTRIES = 500


class ThinkingEntry(BaseModel):
    timestamp: str = Field(..., max_length=64)
    note: str = Field(..., max_length=10_000)


class CodeRange(BaseModel):
    """code_submission[start:end], whose text is `quote`. `before` / `after` are
    the code around it, filled in by the server (services/code_links.py)."""
    start: int = Field(..., ge=0)
    end: int = Field(..., ge=1)
    quote: str = Field(..., min_length=1, max_length=100_000)
    before: str = Field("", max_length=64)
    after: str = Field("", max_length=64)


class CodeLink(BaseModel):
    """One walkthrough link: optimized_approach_notes[start:end] (whose text is
    `quote`) explains these whole code lines (1-based) and/or these exact pieces
    of the code. At least one of the two. Rules: services/code_links.py."""
    start: int = Field(..., ge=0)
    end: int = Field(..., ge=1)
    quote: str = Field(..., min_length=1, max_length=20_000)
    lines: List[int] = Field(default_factory=list, max_length=MAX_LINES_PER_LINK)
    ranges: List[CodeRange] = Field(default_factory=list, max_length=MAX_RANGES_PER_LINK)


class AttemptBase(BaseModel):
    problem_id: int
    mode: Mode
    tier_reached: int = Field(..., ge=0, le=4)
    debug_attempts_count: int = Field(0, ge=0, le=WRONG_TRIES_CAP)
    outcome: Outcome
    brute_force_notes: Optional[str] = Field(None, max_length=MAX_NOTES_LEN)
    optimized_approach_notes: Optional[str] = Field(None, max_length=MAX_NOTES_LEN)
    thinking_log: Optional[List[ThinkingEntry]] = Field(default_factory=list, max_length=MAX_THINKING_ENTRIES)
    confidence_before: Optional[int] = Field(None, ge=1, le=5)
    code_submission: Optional[str] = Field(None, max_length=MAX_CODE_LEN)
    code_links: Optional[List[CodeLink]] = Field(None, max_length=MAX_LINKS)
    # The earlier attempt on this problem whose solution the editors started from.
    based_on_attempt_id: Optional[int] = None


class AttemptCreate(AttemptBase):
    attempted_at: Optional[datetime] = None
    # The user's own date (YYYY-MM-DD) from the browser, for the redo lock.
    client_date: Optional[date] = None
    # The user's IANA time zone from the browser (decision 75). Unknown names are ignored.
    time_zone: Optional[str] = Field(None, max_length=64)


class AttemptUpdate(BaseModel):
    mode: Optional[Mode] = None
    tier_reached: Optional[int] = Field(None, ge=0, le=4)
    debug_attempts_count: Optional[int] = Field(None, ge=0, le=WRONG_TRIES_CAP)
    outcome: Optional[Outcome] = None
    brute_force_notes: Optional[str] = Field(None, max_length=MAX_NOTES_LEN)
    optimized_approach_notes: Optional[str] = Field(None, max_length=MAX_NOTES_LEN)
    thinking_log: Optional[List[ThinkingEntry]] = Field(None, max_length=MAX_THINKING_ENTRIES)
    confidence_before: Optional[int] = Field(None, ge=1, le=5)
    code_submission: Optional[str] = Field(None, max_length=MAX_CODE_LEN)
    code_links: Optional[List[CodeLink]] = Field(None, max_length=MAX_LINKS)


class AttemptOut(AttemptBase):
    id: int
    # Counted by the server's session clock (decision 87); the browser can't send or edit them.
    intake_seconds: Optional[int] = 0
    solve_seconds: Optional[int] = 0
    code_links: List[CodeLink] = []
    problem_title: Optional[str] = None
    attempted_at: Optional[datetime] = None
    # Set only on the response to logging an attempt.
    mastery_weight_before: Optional[float] = None
    mastery_weight: Optional[float] = None
    mastered: Optional[bool] = None
    just_mastered: Optional[bool] = None
    model_config = ConfigDict(from_attributes=True)

    @field_validator("code_links", mode="before")
    @classmethod
    def _no_links(cls, v):
        return v or []


class SolutionVersionOut(BaseModel):
    """One attempt's saved solution: what a redo starts from.
    `number` counts the problem's attempts from the oldest (1)."""
    attempt_id: int
    number: int
    attempted_at: Optional[datetime] = None
    brute_force_notes: Optional[str] = None
    optimized_approach_notes: Optional[str] = None
    code_submission: Optional[str] = None
    code_links: List[CodeLink] = []

    @field_validator("code_links", mode="before")
    @classmethod
    def _no_links(cls, v):
        return v or []


class ReviewResponse(BaseModel):
    problem: ProblemOut
    attempt: Optional[AttemptOut] = None
    attempt_count: int
    all_attempt_ids: List[int]


class MasteryOut(BaseModel):
    """A problem's mastery weight (0-100); mastered at the threshold."""
    problem_id: int
    attempts: int
    weight: float
    threshold: float
    mastered: bool


class RedoLockOut(BaseModel):
    problem_id: int
    locked: bool
    due_date: Optional[date] = None


class ProblemHistoryOut(BaseModel):
    """What earlier logged attempts on one problem add up to."""
    problem_id: int
    attempts: int
    wrong_tries: int


class AttemptSummaryOut(BaseModel):
    """Lightweight per-problem attempt aggregate for list views."""
    problem_id: int
    attempts: int
    best_tier: int
