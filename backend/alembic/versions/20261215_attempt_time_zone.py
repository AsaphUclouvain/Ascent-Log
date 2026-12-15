"""Add attempts.time_zone: the user's IANA time zone when the attempt was logged.

Revision ID: 20261215_attempt_time_zone
Revises: 20261215_attempt_based_on

The attempt's day, its redo dates and the late bonus count in this zone
(decision 75). NULL on older attempts: their days stay UTC, as they were
scheduled. Idempotent like the earlier revisions.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision: str = "20261215_attempt_time_zone"
down_revision: Union[str, None] = "20261215_attempt_based_on"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

COLUMN = "time_zone"


def _has_column() -> bool:
    return any(c["name"] == COLUMN for c in inspect(op.get_bind()).get_columns("attempts"))


def upgrade() -> None:
    if _has_column():
        return
    op.add_column("attempts", sa.Column(COLUMN, sa.String(length=64), nullable=True))


def downgrade() -> None:
    if not _has_column():
        return
    op.drop_column("attempts", COLUMN)
