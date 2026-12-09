"""Add stateful redo queue fields

Revision ID: 20250910_redo_queue_state
Revises:
Create Date: 2025-09-10

Adds explicit queue state to redo_schedule for the dedicated
review-schedule feature (not punishment system):
  - status (active|completed|snoozed|superseded)
  - created_at
  - updated_at
  - last_reviewed_at
  - snoozed_count
  - reason

Idempotent: safe to run on fresh DB (where redo_schedule may not exist yet)
and on existing DBs where columns already exist. No raw ALTER at app startup.

Preserves methodology tier logic via adaptive intervals in application code;
this migration only ensures storage.

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

# revision identifiers, used by Alembic.
revision: str = "20250910_redo_queue_state"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    conn = op.get_bind()
    inspector = inspect(conn)

    tables = inspector.get_table_names()
    if "redo_schedule" not in tables:
        # Fresh DB — create all tables directly from models (includes new columns).
        # This makes `alembic upgrade head` sufficient as a sole initialization step.
        # Idempotent: create_all is a no-op if tables already exist.
        from app.core.database import Base

        # Ensure models are imported so Base.metadata is populated
        import app.models  # noqa: F401

        Base.metadata.create_all(bind=conn)
        return

    cols = {c["name"] for c in inspector.get_columns("redo_schedule")}

    # Use batch for SQLite compatibility (ALTER TABLE limitations)
    with op.batch_alter_table("redo_schedule", schema=None) as batch_op:
        if "status" not in cols:
            batch_op.add_column(
                sa.Column("status", sa.String(), nullable=False, server_default="active")
            )
        if "created_at" not in cols:
            batch_op.add_column(
                sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=True)
            )
        if "updated_at" not in cols:
            batch_op.add_column(
                sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=True)
            )
        if "last_reviewed_at" not in cols:
            batch_op.add_column(
                sa.Column("last_reviewed_at", sa.DateTime(timezone=True), nullable=True)
            )
        if "snoozed_count" not in cols:
            batch_op.add_column(
                sa.Column("snoozed_count", sa.Integer(), nullable=False, server_default="0")
            )
        if "reason" not in cols:
            batch_op.add_column(sa.Column("reason", sa.Text(), nullable=True))

    # Backfill for legacy rows — idempotent (COALESCE guards already-filled rows)
    # Use plain SQL so it works on both Postgres and SQLite.
    try:
        op.execute(
            "UPDATE redo_schedule SET status = 'completed' WHERE completed_at IS NOT NULL AND (status IS NULL OR status = 'active')"
        )
    except Exception:
        pass
    try:
        op.execute("UPDATE redo_schedule SET status = 'active' WHERE status IS NULL AND completed_at IS NULL")
    except Exception:
        pass
    try:
        op.execute(
            "UPDATE redo_schedule SET created_at = COALESCE(created_at, CURRENT_TIMESTAMP) WHERE created_at IS NULL"
        )
    except Exception:
        pass
    try:
        op.execute(
            "UPDATE redo_schedule SET updated_at = COALESCE(updated_at, created_at, CURRENT_TIMESTAMP) WHERE updated_at IS NULL"
        )
    except Exception:
        pass
    try:
        op.execute("UPDATE redo_schedule SET snoozed_count = 0 WHERE snoozed_count IS NULL")
    except Exception:
        pass

    # --- Problems table evolution (previously done via runtime ALTER) ---
    # Kept here for completeness so fresh and existing DBs converge via migration
    # instead of startup mutation. Idempotent checks.
    if "problems" in inspector.get_table_names():
        prob_cols = {c["name"] for c in inspector.get_columns("problems")}
        with op.batch_alter_table("problems", schema=None) as batch_op:
            if "description_html" not in prob_cols:
                batch_op.add_column(sa.Column("description_html", sa.Text(), nullable=True))
            if "fetched_tags" not in prob_cols:
                # JSON type is stored as TEXT/JSON depending on dialect
                batch_op.add_column(sa.Column("fetched_tags", sa.JSON(), nullable=True))
            if "fetched_difficulty" not in prob_cols:
                batch_op.add_column(sa.Column("fetched_difficulty", sa.String(), nullable=True))
            if "source_fetched_at" not in prob_cols:
                batch_op.add_column(sa.Column("source_fetched_at", sa.DateTime(timezone=True), nullable=True))
            if "fetch_source" not in prob_cols:
                batch_op.add_column(sa.Column("fetch_source", sa.String(), nullable=True))
            if "leetcode_slug" not in prob_cols:
                batch_op.add_column(sa.Column("leetcode_slug", sa.String(), nullable=True))
            if "is_premium" not in prob_cols:
                batch_op.add_column(
                    sa.Column("is_premium", sa.Boolean(), nullable=False, server_default=sa.text("0"))
                )
        # Check before creating the index; PostgreSQL aborts the transaction when
        # CREATE INDEX encounters an existing index, even if the error is caught.
        problem_indexes = {index["name"] for index in inspect(conn).get_indexes("problems")}
        if "ix_problems_leetcode_slug" not in problem_indexes:
            op.create_index("ix_problems_leetcode_slug", "problems", ["leetcode_slug"], unique=True)


def downgrade() -> None:
    conn = op.get_bind()
    inspector = inspect(conn)
    if "redo_schedule" not in inspector.get_table_names():
        return
    cols = {c["name"] for c in inspector.get_columns("redo_schedule")}

    # Downgrade is best-effort; SQLite batch mode handles drop.
    # In production you would not downgrade this migration after data is written,
    # but we provide it for completeness and reviewability.
    with op.batch_alter_table("redo_schedule", schema=None) as batch_op:
        if "reason" in cols:
            batch_op.drop_column("reason")
        if "snoozed_count" in cols:
            batch_op.drop_column("snoozed_count")
        if "last_reviewed_at" in cols:
            batch_op.drop_column("last_reviewed_at")
        if "updated_at" in cols:
            batch_op.drop_column("updated_at")
        if "created_at" in cols:
            batch_op.drop_column("created_at")
        if "status" in cols:
            batch_op.drop_column("status")
