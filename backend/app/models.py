from sqlalchemy import Column, Integer, String, Text, DateTime, Date, ForeignKey, Float, JSON, Boolean, Enum as SAEnum
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
import enum
from datetime import datetime, timezone
from .database import Base

class Difficulty(str, enum.Enum):
    easy = "Easy"
    medium = "Medium"
    hard = "Hard"

class Mode(str, enum.Enum):
    neetcode_learning = "neetcode_learning"
    daily_recognition = "daily_recognition"
    sql_practice = "sql_practice"

class Outcome(str, enum.Enum):
    solved = "solved"
    unresolved = "unresolved"
    gave_up = "gave_up"

class ProblemList(Base):
    __tablename__ = "problem_lists"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)  # "NeetCode 150" | "LeetCode Daily Practice"
    slug = Column(String, nullable=False, unique=True, index=True)
    is_curated = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    memberships = relationship("ProblemListMembership", back_populates="problem_list", cascade="all, delete-orphan")


class ProblemListMembership(Base):
    __tablename__ = "problem_list_memberships"
    problem_id = Column(Integer, ForeignKey("problems.id", ondelete="CASCADE"), primary_key=True)
    list_id = Column(Integer, ForeignKey("problem_lists.id", ondelete="CASCADE"), primary_key=True)
    added_at = Column(DateTime(timezone=True), server_default=func.now())

    problem = relationship("Problem", back_populates="list_memberships")
    problem_list = relationship("ProblemList", back_populates="memberships")


class Problem(Base):
    __tablename__ = "problems"
    id = Column(Integer, primary_key=True, index=True)
    title = Column(String, nullable=False)
    leetcode_url = Column(String, nullable=True)
    leetcode_slug = Column(String, nullable=True, unique=True, index=True)  # natural key, e.g. "two-sum"
    difficulty = Column(String, nullable=True)  # Easy/Medium/Hard
    is_premium = Column(Boolean, nullable=False, default=False)
    patterns = Column(JSON, nullable=True, default=list)  # Array of strings e.g. ["Sliding Window"]
    constraints_text = Column(Text, nullable=True)
    # reference material shown next to the intake form — does NOT replace
    # constraints_text, which stays user-filled per attempt per Intake Protocol.
    # Populated by backfill_kaggle_leetcode_problems.py (kaggle dataset) or quick-add (kaggle lookup).
    description_html = Column(Text, nullable=True)
    # Source-of-truth metadata fetched from kaggle/huggingface — strictly descriptive,
    # never solution/hint text. Kept separate from hand-curated `patterns` used
    # by the pattern-radar.
    fetched_tags = Column(JSON, nullable=True)  # e.g. ["Array", "Hash Table"]
    fetched_difficulty = Column(String, nullable=True)  # Easy/Medium/Hard as returned
    source_fetched_at = Column(DateTime(timezone=True), nullable=True)
    fetch_source = Column(String, nullable=True)  # 'kaggle_dataset' | 'quick-add-kaggle' | 'manual' | 'huggingface-raw'
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    attempts = relationship("Attempt", back_populates="problem", cascade="all, delete-orphan")
    list_memberships = relationship("ProblemListMembership", back_populates="problem", cascade="all, delete-orphan")

class Attempt(Base):
    __tablename__ = "attempts"
    id = Column(Integer, primary_key=True, index=True)
    problem_id = Column(Integer, ForeignKey("problems.id", ondelete="CASCADE"), nullable=False)
    attempted_at = Column(DateTime(timezone=True), server_default=func.now())
    mode = Column(String, nullable=False)  # neetcode_learning | daily_recognition | sql_practice
    intake_seconds = Column(Integer, nullable=True, default=0)
    solve_seconds = Column(Integer, nullable=True, default=0)
    tier_reached = Column(Integer, nullable=False)  # 0-4
    debug_attempts_count = Column(Integer, default=0)
    outcome = Column(String, nullable=False)  # solved | unresolved | gave_up
    brute_force_notes = Column(Text, nullable=True)
    optimized_approach_notes = Column(Text, nullable=True)
    thinking_log = Column(JSON, nullable=True, default=list)  # array of {timestamp, note}
    confidence_before = Column(Integer, nullable=True)  # 1-5
    code_submission = Column(Text, nullable=True)

    problem = relationship("Problem", back_populates="attempts")
    redo_schedules = relationship("RedoSchedule", back_populates="attempt", cascade="all, delete-orphan")

class RedoStatus(str, enum.Enum):
    active = "active"
    completed = "completed"
    snoozed = "snoozed"
    superseded = "superseded"


class RedoSchedule(Base):
    __tablename__ = "redo_schedule"
    id = Column(Integer, primary_key=True, index=True)
    attempt_id = Column(Integer, ForeignKey("attempts.id", ondelete="CASCADE"), nullable=False)
    due_date = Column(Date, nullable=False)
    completed_at = Column(DateTime(timezone=True), nullable=True)
    # denormalize tier/problem for easy sorting without join in some queries, but we join anyway
    tier_at_creation = Column(Integer, nullable=True)

    # --- stateful queue fields (added for robust scheduling) ---
    status = Column(String, nullable=False, default=RedoStatus.active.value, server_default="active")
    created_at = Column(DateTime(timezone=True), server_default=func.now(), default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)
    last_reviewed_at = Column(DateTime(timezone=True), nullable=True)
    snoozed_count = Column(Integer, nullable=False, default=0, server_default="0")
    reason = Column(Text, nullable=True)

    attempt = relationship("Attempt", back_populates="redo_schedules")


class Quote(Base):
    """Motivational quotes from Hugging Face dataset asuender/motivational-quotes.
    Maps 1:1 to the dataset's `quotes` config (quote, author) and optionally
    `quotes_extended` (quote, author, prompt).
    Deduplicated on (quote, author) natural key at application level; no DB
    unique constraint on TEXT to keep SQLite/Postgres portable.
    Populated by backfill_huggingface_quotes.py (primary: raw jsonl, fallback: datasets-server API).
    """
    __tablename__ = "quotes"
    id = Column(Integer, primary_key=True, index=True)
    quote = Column(Text, nullable=False, index=True)  # full quote text, e.g. "Be yourself..."
    author = Column(String, nullable=True, index=True)  # e.g. "Roy T. Bennett"
    prompt = Column(Text, nullable=True)  # only for quotes_extended config
    dataset_config = Column(String, nullable=True, index=True)  # 'quotes' | 'quotes_extended'
    # audit — mirrors Problem.fetch_source / source_fetched_at pattern
    fetch_source = Column(String, nullable=True)  # 'huggingface-raw' | 'datasets-server'
    source_fetched_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

class ToolboxAttempt(Base):
    """Practice attempt for the Python Fundamentals Toolbox.

    Topic content lives in app.toolbox_catalog (static); only results
    are persisted here. Minimal fields, no scoring/gamification.
    """
    __tablename__ = "toolbox_attempts"
    id = Column(Integer, primary_key=True, index=True)
    topic_slug = Column(String, nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    passed = Column(Boolean, nullable=False, default=False)
    confidence = Column(Integer, nullable=True)  # 1-5
    submitted_code = Column(Text, nullable=True)
    test_summary = Column(JSON, nullable=True)  # {passed, total, results/status}
    note = Column(Text, nullable=True)


class SyncState(Base):
    """Simple key/value marker for idempotent backfills.
    Used by backfill_huggingface_quotes.py to avoid re-fetching the HF dataset on every boot.
    Key format: "quotes_backfill:<config>" -> value "done"
    Follows same lightweight pattern as Problem sync columns — no Alembic migration,
    Base.metadata.create_all creates it on first run.
    """
    __tablename__ = "sync_state"
    key = Column(String, primary_key=True)  # e.g. "quotes_backfill:quotes"
    value = Column(String, nullable=True)  # e.g. "done"
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
