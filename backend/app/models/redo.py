import enum
from datetime import datetime, timezone

from sqlalchemy import Column, Date, DateTime, ForeignKey, Index, Integer, String, Text, func
from sqlalchemy.orm import relationship

from ..core.database import Base


class RedoStatus(str, enum.Enum):
    active = "active"
    completed = "completed"
    snoozed = "snoozed"
    superseded = "superseded"


class RedoSchedule(Base):
    __tablename__ = "redo_schedule"
    __table_args__ = (
        Index("ix_redo_schedule_status_due", "status", "due_date"),
    )
    id = Column(Integer, primary_key=True, index=True)
    attempt_id = Column(
        Integer, ForeignKey("attempts.id", ondelete="CASCADE"), nullable=False, index=True
    )
    due_date = Column(Date, nullable=False)
    completed_at = Column(DateTime(timezone=True), nullable=True)
    tier_at_creation = Column(Integer, nullable=True)

    status = Column(
        String, nullable=False, default=RedoStatus.active.value, server_default="active"
    )
    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )
    updated_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )
    last_reviewed_at = Column(DateTime(timezone=True), nullable=True)
    snoozed_count = Column(Integer, nullable=False, default=0, server_default="0")
    reason = Column(Text, nullable=True)

    attempt = relationship("Attempt", back_populates="redo_schedules")
