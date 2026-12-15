"""Add attempts.code_links: the walkthrough's links from explanation spans to code lines.

Revision ID: 20261215_attempt_code_links
Revises: 20261215_practice_days

A JSON list of {start, end, quote, lines} (see app/services/code_links.py). NULL on
older attempts, read as no links. Idempotent like the earlier revisions.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision: str = "20261215_attempt_code_links"
down_revision: Union[str, None] = "20261215_practice_days"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_column() -> bool:
    return any(c["name"] == "code_links" for c in inspect(op.get_bind()).get_columns("attempts"))


def upgrade() -> None:
    if not _has_column():
        op.add_column("attempts", sa.Column("code_links", sa.JSON(), nullable=True))


def downgrade() -> None:
    if _has_column():
        op.drop_column("attempts", "code_links")
