"""Add toolbox_attempts table for Python Fundamentals Toolbox.

Revision ID: 20260922_toolbox_attempts
Revises: 20250910_redo_queue_state

Idempotent: creates toolbox_attempts only when missing, so it is safe
on fresh DBs (create_all path) and existing DBs. Portable across
SQLite and Postgres (boolean server_default uses sa.false()).

Note: on Postgres the whole migration runs in one transaction, so this
script never swallows DDL errors — a failed statement must propagate so
Alembic rolls back instead of poisoning the transaction and failing the
version stamp with InFailedSqlTransaction.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision: str = "20260922_toolbox_attempts"
down_revision: Union[str, None] = "20250910_redo_queue_state"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    conn = op.get_bind()
    inspector = inspect(conn)
    if "toolbox_attempts" not in inspector.get_table_names():
        op.create_table(
            "toolbox_attempts",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("topic_slug", sa.String(), nullable=False, index=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
            sa.Column("passed", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("confidence", sa.Integer(), nullable=True),
            sa.Column("submitted_code", sa.Text(), nullable=True),
            sa.Column("test_summary", sa.JSON(), nullable=True),
            sa.Column("note", sa.Text(), nullable=True),
        )
        # op.create_table already emits CREATE INDEX for the indexed
        # topic_slug column; only add a differently-named index if absent.
        # Refresh inspection (reads the new table) — no blind try/except.
        names = {ix["name"] for ix in inspect(conn).get_indexes("toolbox_attempts")}
        if "ix_toolbox_attempts_id" not in names:
            op.create_index("ix_toolbox_attempts_id", "toolbox_attempts", ["id"])


def downgrade() -> None:
    conn = op.get_bind()
    inspector = inspect(conn)
    if "toolbox_attempts" in inspector.get_table_names():
        # Dropping the table drops its indexes on both dialects; the
        # explicit index drops are best-effort for reviewability.
        names = {ix["name"] for ix in inspector.get_indexes("toolbox_attempts")}
        if "ix_toolbox_attempts_id" in names:
            op.drop_index("ix_toolbox_attempts_id", table_name="toolbox_attempts")
        op.drop_table("toolbox_attempts")
