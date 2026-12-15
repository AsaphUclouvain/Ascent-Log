"""Add practice_days: the days a user started work in a session, for the streak.

Revision ID: 20261215_practice_days
Revises: 20261211_problem_sources

Idempotent like the earlier revisions: the table is only created when missing.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision: str = "20261215_practice_days"
down_revision: Union[str, None] = "20261211_problem_sources"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    inspector = inspect(op.get_bind())
    if "practice_days" in inspector.get_table_names():
        return
    op.create_table(
        "practice_days",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("day", sa.Date(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.UniqueConstraint("user_id", "day", name="uq_practice_days_user_day"),
    )
    op.create_index("ix_practice_days_user_id", "practice_days", ["user_id"])


def downgrade() -> None:
    inspector = inspect(op.get_bind())
    if "practice_days" in inspector.get_table_names():
        op.drop_table("practice_days")
