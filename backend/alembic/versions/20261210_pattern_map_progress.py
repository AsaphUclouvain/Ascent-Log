"""Add pattern_map_progress: the last mastery-map ring passed per user, list, pattern.

Revision ID: 20261210_pattern_map_progress
Revises: 20261209_users_and_ownership

Idempotent like the earlier revisions: the table is only created when missing.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision: str = "20261210_pattern_map_progress"
down_revision: Union[str, None] = "20261209_users_and_ownership"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    inspector = inspect(op.get_bind())
    if "pattern_map_progress" in inspector.get_table_names():
        return
    op.create_table(
        "pattern_map_progress",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("list_slug", sa.String(), nullable=False),
        sa.Column("pattern", sa.String(), nullable=False),
        sa.Column("ring_index", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.UniqueConstraint("user_id", "list_slug", "pattern", name="uq_pattern_map_progress"),
    )
    op.create_index("ix_pattern_map_progress_user_id", "pattern_map_progress", ["user_id"])


def downgrade() -> None:
    inspector = inspect(op.get_bind())
    if "pattern_map_progress" in inspector.get_table_names():
        op.drop_table("pattern_map_progress")
