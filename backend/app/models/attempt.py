import enum

from sqlalchemy import JSON, Column, DateTime, ForeignKey, Index, Integer, String, Text, func
from sqlalchemy.orm import relationship

from ..core.database import Base


class Mode(str, enum.Enum):
    """The session tab an attempt was logged from: All or one group (app/core/groups.py).
    A record only; no rule reads it. Sources are never tabs, so never a mode."""

    all = "all"
    neetcode_150 = "neetcode-150"
    blind_75 = "blind-75"
    all_sql = "all-sql"
    manual_entries = "manual-entries"

    @classmethod
    def _missing_(cls, value):
        # Values used before the tabs became groups.
        return {
            "neetcode_learning": cls.neetcode_150,
            "daily_recognition": cls.all,
            "sql_practice": cls.all_sql,
            "leetcode": cls.all,
            "datalemur": cls.all_sql,
        }.get(value)


class Outcome(str, enum.Enum):
    solved = "solved"
    unresolved = "unresolved"
    gave_up = "gave_up"


class Attempt(Base):
    __tablename__ = "attempts"
    __table_args__ = (
        Index("ix_attempts_user_problem_at", "user_id", "problem_id", "attempted_at"),
        Index("ix_attempts_user_at", "user_id", "attempted_at"),
        Index("ix_attempts_based_on", "based_on_attempt_id"),
    )
    id = Column(Integer, primary_key=True, index=True)
    problem_id = Column(
        Integer, ForeignKey("problems.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True
    )
    attempted_at = Column(DateTime(timezone=True), server_default=func.now())
    # The user's IANA time zone when it was logged (e.g. Europe/Brussels): the
    # attempt's day, its redo dates and the late bonus count in it (decision 75).
    # NULL on older attempts: their days stay UTC, as they were scheduled.
    time_zone = Column(String(64), nullable=True)
    mode = Column(String, nullable=False)
    intake_seconds = Column(Integer, nullable=True, default=0)
    solve_seconds = Column(Integer, nullable=True, default=0)
    tier_reached = Column(Integer, nullable=False)
    debug_attempts_count = Column(Integer, default=0)
    outcome = Column(String, nullable=False)
    brute_force_notes = Column(Text, nullable=True)
    optimized_approach_notes = Column(Text, nullable=True)
    thinking_log = Column(JSON, nullable=True, default=list)
    confidence_before = Column(Integer, nullable=True)
    code_submission = Column(Text, nullable=True)
    # Walkthrough links from optimized_approach_notes spans to code_submission lines
    # (services/code_links.py). NULL on older attempts: no links.
    code_links = Column(JSON, nullable=True)
    # The earlier attempt whose solution this one's editors started from (a redo
    # starts from the latest version). NULL: written from scratch, or that attempt
    # was deleted. Every attempt keeps its own copy, so versions never change.
    based_on_attempt_id = Column(
        Integer, ForeignKey("attempts.id", ondelete="SET NULL"), nullable=True
    )

    problem = relationship("Problem", back_populates="attempts")

    @property
    def problem_title(self):
        return self.problem.title if self.problem else None
    redo_schedules = relationship(
        "RedoSchedule", back_populates="attempt", cascade="all, delete-orphan"
    )
