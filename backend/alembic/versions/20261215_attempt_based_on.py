"""Add attempts.based_on_attempt_id: the earlier attempt whose solution a redo started from.

Revision ID: 20261215_attempt_based_on
Revises: 20261215_attempt_code_links

A redo's editors start from the problem's latest saved solution; every attempt keeps
its own copy, and this column records which version it started from. NULL on older
attempts and on ones written from scratch. Idempotent like the earlier revisions.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision: str = "20261215_attempt_based_on"
down_revision: Union[str, None] = "20261215_attempt_code_links"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

COLUMN = "based_on_attempt_id"
FK = "fk_attempts_based_on_attempt_id"


def _has_column() -> bool:
    return any(c["name"] == COLUMN for c in inspect(op.get_bind()).get_columns("attempts"))


def upgrade() -> None:
    if _has_column():
        return
    op.add_column("attempts", sa.Column(COLUMN, sa.Integer(), nullable=True))
    # SQLite cannot add a constraint to an existing table; the column works without it
    # (deleting an attempt clears references in the router too).
    if op.get_bind().dialect.name != "sqlite":
        op.create_foreign_key(FK, "attempts", "attempts", [COLUMN], ["id"], ondelete="SET NULL")


def downgrade() -> None:
    if not _has_column():
        return
    if op.get_bind().dialect.name != "sqlite":
        op.drop_constraint(FK, "attempts", type_="foreignkey")
    op.drop_column("attempts", COLUMN)
