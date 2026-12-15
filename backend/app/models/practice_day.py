from sqlalchemy import Column, Date, DateTime, ForeignKey, Integer, UniqueConstraint, func

from ..core.database import Base


class PracticeDay(Base):
    """A day the user started work in a session (pressed Start on a problem), on the
    user's own calendar. With the days that have a logged attempt, it makes the
    streak (services/streak.py). Trust-based: no minimum time, no check of what
    was done. One row per user and day."""

    __tablename__ = "practice_days"
    __table_args__ = (UniqueConstraint("user_id", "day", name="uq_practice_days_user_day"),)
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    day = Column(Date, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
