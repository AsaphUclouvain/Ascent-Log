from sqlalchemy import Column, DateTime, ForeignKey, Integer, LargeBinary, String, func

from ..core.database import Base


class MarkdownImage(Base):
    __tablename__ = "markdown_images"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True)
    filename = Column(String, nullable=False)
    content_type = Column(String, nullable=False)
    size_bytes = Column(Integer, nullable=False)
    data = Column(LargeBinary, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
