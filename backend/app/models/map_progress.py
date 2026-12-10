from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, UniqueConstraint, func

from ..core.database import Base


class PatternMapProgress(Base):
    """The last mastery-map ring a user passed on a pattern, per filter (all, a group or a source).
    Kept so a passed ring stays passed when the pattern gains problems."""

    __tablename__ = "pattern_map_progress"
    __table_args__ = (
        UniqueConstraint("user_id", "filter_slug", "pattern", name="uq_pattern_map_progress"),
    )
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    filter_slug = Column(String, nullable=False)
    pattern = Column(String, nullable=False)
    ring_index = Column(Integer, nullable=False, default=0)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
