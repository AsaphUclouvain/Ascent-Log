"""Add session_timers: the server-owned session clock per user (decision 87).

Revision ID: 20261215_session_timers
Revises: 20261215_attempt_time_zone

Idempotent like the earlier revisions: the table is only created when missing.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision: str = "20261215_session_timers"
down_revision: Union[str, None] = "20261215_attempt_time_zone"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    inspector = inspect(op.get_bind())
    if "session_timers" in inspector.get_table_names():
        return
    op.create_table(
        "session_timers",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("problem_id", sa.Integer(), sa.ForeignKey("problems.id", ondelete="CASCADE"), nullable=False),
        sa.Column("phase", sa.String(8), nullable=False, server_default="idle"),
        sa.Column("intake_seconds", sa.Float(), nullable=False, server_default="0"),
        sa.Column("solve_seconds", sa.Float(), nullable=False, server_default="0"),
        sa.Column("running_since", sa.DateTime(timezone=True), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index("ix_session_timers_user_id", "session_timers", ["user_id"], unique=True)


def downgrade() -> None:
    inspector = inspect(op.get_bind())
    if "session_timers" in inspector.get_table_names():
        op.drop_table("session_timers")
