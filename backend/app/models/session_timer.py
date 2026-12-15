from sqlalchemy import Column, DateTime, Float, ForeignKey, Integer, String, func

from ..core.database import Base


class SessionTimer(Base):
    """The session clock of the problem a user is working on (decision 87). The server
    owns it: the seconds already banked in each phase, and the server moment the running
    phase started. Time keeps counting while the user is away (on LeetCode, another tab,
    a reload), and logging the attempt takes the time from here, never from the browser.
    One row per user: starting another problem starts a new clock; logging deletes it."""

    __tablename__ = "session_timers"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True, index=True)
    problem_id = Column(Integer, ForeignKey("problems.id", ondelete="CASCADE"), nullable=False)
    # "idle" (paused) | "intake" | "solve"
    phase = Column(String(8), nullable=False, default="idle")
    intake_seconds = Column(Float, nullable=False, default=0.0)
    solve_seconds = Column(Float, nullable=False, default=0.0)
    # Server time the running phase started; null while paused.
    running_since = Column(DateTime(timezone=True), nullable=True)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
