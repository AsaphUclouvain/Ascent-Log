import enum

from sqlalchemy import JSON, Boolean, Column, DateTime, ForeignKey, Index, Integer, String, Text, UniqueConstraint, func, text
from sqlalchemy.orm import relationship

from ..core.database import Base


class Difficulty(str, enum.Enum):
    easy = "Easy"
    medium = "Medium"
    hard = "Hard"


class Group(Base):
    """A study set of problems, such as NeetCode 150. A problem can be in any number of
    groups. Users cannot create groups; the list lives in app/core/groups.py.
    (Where a problem comes from is its source, a column on Problem, not a group.)"""

    __tablename__ = "groups"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    slug = Column(String, nullable=False, unique=True, index=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    memberships = relationship(
        "GroupMembership",
        back_populates="group",
        cascade="all, delete-orphan",
    )


class GroupMembership(Base):
    """A problem in a group. ``user_id`` is NULL for a shared group (same for everyone)
    and the owner's id for a per-user group such as Manual entries."""

    __tablename__ = "group_memberships"
    __table_args__ = (
        UniqueConstraint("group_id", "problem_id", "user_id", name="uq_group_membership"),
        # NULL != NULL in SQL UNIQUE constraints, so guard shared rows explicitly.
        Index(
            "uq_group_membership_shared",
            "group_id",
            "problem_id",
            unique=True,
            postgresql_where=text("user_id IS NULL"),
            sqlite_where=text("user_id IS NULL"),
        ),
        Index(
            "uq_group_membership_user",
            "group_id",
            "problem_id",
            "user_id",
            unique=True,
            postgresql_where=text("user_id IS NOT NULL"),
            sqlite_where=text("user_id IS NOT NULL"),
        ),
    )
    id = Column(Integer, primary_key=True)
    problem_id = Column(
        Integer, ForeignKey("problems.id", ondelete="CASCADE"), nullable=False, index=True
    )
    group_id = Column(
        Integer, ForeignKey("groups.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True
    )
    added_at = Column(DateTime(timezone=True), server_default=func.now())

    problem = relationship("Problem", back_populates="group_memberships")
    group = relationship("Group", back_populates="memberships")


class Problem(Base):
    __tablename__ = "problems"
    id = Column(Integer, primary_key=True, index=True)
    title = Column(String, nullable=False, index=True)
    leetcode_url = Column(String, nullable=True)
    leetcode_slug = Column(String, nullable=True, unique=True, index=True)
    # The site the problem comes from: "leetcode" or "datalemur" (see core/labels.py).
    source = Column(String, nullable=True, index=True)
    # The problem's page on its source. LeetCode problems also keep leetcode_url.
    source_url = Column(String, nullable=True, index=True)
    difficulty = Column(String, nullable=True, index=True)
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
    group_memberships = relationship(
        "GroupMembership",
        back_populates="problem",
        cascade="all, delete-orphan",
    )

