from sqlalchemy import JSON, Boolean, Column, DateTime, ForeignKey, Integer, String, Text, func

from ..core.database import Base


class ToolboxAttempt(Base):
    __tablename__ = "toolbox_attempts"
    id = Column(Integer, primary_key=True, index=True)
    topic_slug = Column(String, nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    passed = Column(Boolean, nullable=False, default=False)
    confidence = Column(Integer, nullable=True)
    submitted_code = Column(Text, nullable=True)
    test_summary = Column(JSON, nullable=True)
    note = Column(Text, nullable=True)
