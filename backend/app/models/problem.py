import enum

from sqlalchemy import JSON, Boolean, Column, DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.orm import relationship

from ..core.database import Base


class Difficulty(str, enum.Enum):
    easy = "Easy"
    medium = "Medium"
    hard = "Hard"


class ProblemList(Base):
    __tablename__ = "problem_lists"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    slug = Column(String, nullable=False, unique=True, index=True)
    is_curated = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    memberships = relationship(
        "ProblemListMembership",
        back_populates="problem_list",
        cascade="all, delete-orphan",
    )


class ProblemListMembership(Base):
    __tablename__ = "problem_list_memberships"
    problem_id = Column(
        Integer, ForeignKey("problems.id", ondelete="CASCADE"), primary_key=True
    )
    list_id = Column(
        Integer, ForeignKey("problem_lists.id", ondelete="CASCADE"), primary_key=True
    )
    added_at = Column(DateTime(timezone=True), server_default=func.now())

    problem = relationship("Problem", back_populates="list_memberships")
    problem_list = relationship("ProblemList", back_populates="memberships")


class Problem(Base):
    __tablename__ = "problems"
    id = Column(Integer, primary_key=True, index=True)
    title = Column(String, nullable=False)
    leetcode_url = Column(String, nullable=True)
    leetcode_slug = Column(String, nullable=True, unique=True, index=True)
    difficulty = Column(String, nullable=True)
    is_premium = Column(Boolean, nullable=False, default=False)
    patterns = Column(JSON, nullable=True, default=list)
    constraints_text = Column(Text, nullable=True)
    description_html = Column(Text, nullable=True)
    fetched_tags = Column(JSON, nullable=True)
    fetched_difficulty = Column(String, nullable=True)
    source_fetched_at = Column(DateTime(timezone=True), nullable=True)
    fetch_source = Column(String, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    attempts = relationship(
        "Attempt", back_populates="problem", cascade="all, delete-orphan"
    )
    list_memberships = relationship(
        "ProblemListMembership",
        back_populates="problem",
        cascade="all, delete-orphan",
    )
