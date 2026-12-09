import enum

from sqlalchemy import JSON, Column, DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.orm import relationship

from ..core.database import Base


class Mode(str, enum.Enum):
    neetcode_learning = "neetcode_learning"
    daily_recognition = "daily_recognition"
    sql_practice = "sql_practice"


class Outcome(str, enum.Enum):
    solved = "solved"
    unresolved = "unresolved"
    gave_up = "gave_up"


class Attempt(Base):
    __tablename__ = "attempts"
    id = Column(Integer, primary_key=True, index=True)
    problem_id = Column(
        Integer, ForeignKey("problems.id", ondelete="CASCADE"), nullable=False
    )
    user_id = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True
    )
    attempted_at = Column(DateTime(timezone=True), server_default=func.now())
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

    problem = relationship("Problem", back_populates="attempts")

    @property
    def problem_title(self):
        return self.problem.title if self.problem else None
    redo_schedules = relationship(
        "RedoSchedule", back_populates="attempt", cascade="all, delete-orphan"
    )
