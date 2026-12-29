"""Add performance indexes and partial unique indexes on group_memberships.

Revision ID: 20261221_indexes_and_membership_uq
Revises: 20261215_session_timers

Idempotent across PostgreSQL and SQLite: checks existing indexes before creating
and deduplicates any existing shared group_memberships rows before enforcing uniqueness.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect, text

revision: str = "20261221_indexes_and_membership_uq"
down_revision: Union[str, None] = "20261215_session_timers"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _index_names(inspector, table: str) -> set[str]:
    if table not in inspector.get_table_names():
        return set()
    return {ix["name"] for ix in inspector.get_indexes(table)}


def _create_index_if_missing(inspector, name: str, table: str, cols: list[str], **kwargs) -> None:
    if table in inspector.get_table_names() and name not in _index_names(inspector, table):
        op.create_index(name, table, cols, **kwargs)


def upgrade() -> None:
    bind = op.get_bind()
    inspector = inspect(bind)

    # Deduplicate any duplicate shared/per-user memberships before adding partial unique indexes.
    if "group_memberships" in inspector.get_table_names():
        bind.execute(
            text(
                """
                DELETE FROM group_memberships
                WHERE id NOT IN (
                    SELECT MIN(id) FROM group_memberships
                    GROUP BY group_id, problem_id, COALESCE(user_id, -1)
                )
                """
            )
        )
        _create_index_if_missing(
            inspector,
            "uq_group_membership_shared",
            "group_memberships",
            ["group_id", "problem_id"],
            unique=True,
            postgresql_where=text("user_id IS NULL"),
            sqlite_where=text("user_id IS NULL"),
        )
        _create_index_if_missing(
            inspector,
            "uq_group_membership_user",
            "group_memberships",
            ["group_id", "problem_id", "user_id"],
            unique=True,
            postgresql_where=text("user_id IS NOT NULL"),
            sqlite_where=text("user_id IS NOT NULL"),
        )

    _create_index_if_missing(inspector, "ix_problems_title", "problems", ["title"])
    _create_index_if_missing(inspector, "ix_problems_difficulty", "problems", ["difficulty"])
    _create_index_if_missing(inspector, "ix_attempts_problem_id", "attempts", ["problem_id"])
    _create_index_if_missing(
        inspector, "ix_attempts_user_problem_at", "attempts", ["user_id", "problem_id", "attempted_at"]
    )
    _create_index_if_missing(inspector, "ix_attempts_user_at", "attempts", ["user_id", "attempted_at"])
    _create_index_if_missing(inspector, "ix_attempts_based_on", "attempts", ["based_on_attempt_id"])
    _create_index_if_missing(inspector, "ix_redo_schedule_attempt_id", "redo_schedule", ["attempt_id"])
    _create_index_if_missing(inspector, "ix_redo_schedule_status_due", "redo_schedule", ["status", "due_date"])
    _create_index_if_missing(inspector, "ix_user_sessions_expires_at", "user_sessions", ["expires_at"])


def downgrade() -> None:
    bind = op.get_bind()
    inspector = inspect(bind)
    for table, name in (
        ("user_sessions", "ix_user_sessions_expires_at"),
        ("redo_schedule", "ix_redo_schedule_status_due"),
        ("redo_schedule", "ix_redo_schedule_attempt_id"),
        ("attempts", "ix_attempts_based_on"),
        ("attempts", "ix_attempts_user_at"),
        ("attempts", "ix_attempts_user_problem_at"),
        ("attempts", "ix_attempts_problem_id"),
        ("problems", "ix_problems_difficulty"),
        ("problems", "ix_problems_title"),
        ("group_memberships", "uq_group_membership_user"),
        ("group_memberships", "uq_group_membership_shared"),
    ):
        if name in _index_names(inspector, table):
            op.drop_index(name, table_name=table)
