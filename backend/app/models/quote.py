from sqlalchemy import Column, DateTime, Integer, String, Text, func

from ..core.database import Base


class Quote(Base):
    __tablename__ = "quotes"
    id = Column(Integer, primary_key=True, index=True)
    quote = Column(Text, nullable=False, index=True)
    author = Column(String, nullable=True, index=True)
    prompt = Column(Text, nullable=True)
    dataset_config = Column(String, nullable=True, index=True)
    fetch_source = Column(String, nullable=True)
    source_fetched_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
