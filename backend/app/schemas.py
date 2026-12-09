from pydantic import BaseModel, Field, HttpUrl, ConfigDict
from typing import Optional, List, Any
from datetime import datetime, date
from enum import Enum

class Difficulty(str, Enum):
    Easy = "Easy"
    Medium = "Medium"
    Hard = "Hard"

class Mode(str, Enum):
    neetcode_learning = "neetcode_learning"
    daily_recognition = "daily_recognition"
    sql_practice = "sql_practice"

class Outcome(str, Enum):
    solved = "solved"
    unresolved = "unresolved"
    gave_up = "gave_up"

# ---- Problem ----
class ProblemBase(BaseModel):
    title: str
    leetcode_url: Optional[str] = None
    difficulty: Optional[str] = None
    patterns: Optional[List[str]] = []
    constraints_text: Optional[str] = None
    description_html: Optional[str] = None
    fetched_tags: Optional[List[str]] = None
    fetched_difficulty: Optional[str] = None
    source_fetched_at: Optional[datetime] = None
    fetch_source: Optional[str] = None
    list_slug: Optional[str] = None
    attempts_count: int = 0

class ProblemCreate(ProblemBase):
    pass

class ManualEntryRequest(ProblemCreate):
    force: bool = False

class ProblemUpdate(BaseModel):
    title: Optional[str] = None
    leetcode_url: Optional[str] = None
    difficulty: Optional[str] = None
    patterns: Optional[List[str]] = None
    constraints_text: Optional[str] = None
    description_html: Optional[str] = None
    fetched_tags: Optional[List[str]] = None
    fetched_difficulty: Optional[str] = None
    source_fetched_at: Optional[datetime] = None
    fetch_source: Optional[str] = None

class ProblemOut(ProblemBase):
    id: int
    created_at: Optional[datetime] = None
    model_config = ConfigDict(from_attributes=True)

# ---- Attempt ----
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
    attempted_at: Optional[datetime] = None
    model_config = ConfigDict(from_attributes=True)

class ReviewResponse(BaseModel):
    problem: ProblemOut
    attempt: Optional[AttemptOut] = None
    attempt_count: int
    all_attempt_ids: List[int]

class QuickAddRequest(BaseModel):
    leetcode_url: str
    list_slug: str

class ProblemListOut(BaseModel):
    id: int
    name: str
    slug: str
    is_curated: bool
    created_at: Optional[datetime] = None
    model_config = ConfigDict(from_attributes=True)

# ---- Redo ----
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
    # enriched
    problem_id: Optional[int] = None
    problem_title: Optional[str] = None
    difficulty: Optional[str] = None
    patterns: Optional[List[str]] = None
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

# ---- Stats ----
class PatternStat(BaseModel):
    pattern: str
    total_attempts: int
    tier_0_1_rate: float
    avg_intake_seconds: Optional[float] = None
    avg_solve_seconds: Optional[float] = None
    last_attempted_at: Optional[datetime] = None
    decay_score: Optional[float] = None  # legacy: kept as map_score for compat (faded axis)
    # --- improved, defensible mastery (optional, additive) ---
    mastery_score: Optional[float] = None  # recency-weighted, outcome-aware 0..1 (before fading)
    weighted_evidence: Optional[float] = None  # sum of recency weights, proxy for recent evidence
    solved_rate: Optional[float] = None  # solved / total, penalizes unresolved/gave_up
    # --- map fidelity: single clear signal with evidence threshold ---
    map_score: Optional[float] = None  # single honest mastery signal 0..1 (mastery * recency * evidence)
    is_low_confidence: Optional[bool] = None  # true if too little recent evidence or stale
    confidence_note: Optional[str] = None  # human-readable reason for low confidence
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
    correlation: Optional[float] = None  # Pearson confidence vs quality (positive = good), rounded, null if n<5
    avg_confidence_when_tier01: Optional[float] = None
    avg_confidence_when_tier34: Optional[float] = None
    # --- improved, defensible calibration (optional, additive) ---
    mean_abs_error: Optional[float] = None  # mean |conf_norm - quality|, lower is better
    well_calibrated_rate: Optional[float] = None  # fraction with |error| <=0.25
    overconfidence_rate: Optional[float] = None  # conf_norm - quality >0.30
    underconfidence_rate: Optional[float] = None  # quality - conf_norm >0.30
    total_points: Optional[int] = None
    explanation: Optional[str] = None

# ---- Toolbox ----
class ToolboxTestCase(BaseModel):
    name: str
    run: str
    expected: Any = None

class ToolboxExample(BaseModel):
    title: str
    code: str

class ToolboxTopicSummary(BaseModel):
    slug: str
    name: str
    category: str
    description: str
    status: Optional[str] = None
    last_practiced_at: Optional[datetime] = None
    due_for_review: Optional[bool] = None
    attempts_count: int = 0

class ToolboxTopicDetail(BaseModel):
    slug: str
    name: str
    category: str
    description: str
    recognition: str
    contract: str
    invariant: str
    complexity: str
    signature: str
    starter: str
    prompt: str
    prelude: str = ""
    reference: Optional[str] = None
    examples: List[ToolboxExample] = []
    tests: List[ToolboxTestCase] = []
    mistakes: List[str] = []
    status: Optional[str] = None
    last_practiced_at: Optional[datetime] = None
    due_for_review: Optional[bool] = None
    attempts_count: int = 0

class ToolboxRunRequest(BaseModel):
    code: str = Field(..., max_length=20000)

class ToolboxTestResult(BaseModel):
    name: str
    passed: bool
    expected: Any = None
    actual: Any = None
    error: Optional[str] = None

class ToolboxRunResult(BaseModel):
    status: str  # ok | syntax_error | runtime_error | timeout | rejected
    message: Optional[str] = None
    passed: int = 0
    total: int = 0
    results: List[ToolboxTestResult] = []

class ToolboxAttemptCreate(BaseModel):
    code: str = Field(..., max_length=20000)
    confidence: int = Field(..., ge=1, le=5)
    note: Optional[str] = Field(None, max_length=500)

class ToolboxAttemptOut(BaseModel):
    id: int
    topic_slug: str
    created_at: Optional[datetime] = None
    passed: bool
    confidence: Optional[int] = None
    submitted_code: Optional[str] = None
    test_summary: Optional[Any] = None
    note: Optional[str] = None
    model_config = ConfigDict(from_attributes=True)


# ---- Quote ----
class QuoteBase(BaseModel):
    quote: str
    author: Optional[str] = None
    prompt: Optional[str] = None
    dataset_config: Optional[str] = None
    fetch_source: Optional[str] = None
    source_fetched_at: Optional[datetime] = None

class QuoteCreate(QuoteBase):
    pass

class QuoteOut(QuoteBase):
    id: int
    created_at: Optional[datetime] = None
    model_config = ConfigDict(from_attributes=True)
