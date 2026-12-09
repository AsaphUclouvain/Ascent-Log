"""Add markdown_images table for uploaded markdown images.

Revision ID: 20261027_markdown_images
Revises: 20260922_toolbox_attempts

Idempotent: creates markdown_images only when missing, so it is safe on
fresh DBs (where the base revision already creates every model table via
create_all) and on existing DBs. Portable across SQLite (BLOB) and
Postgres (BYTEA).
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision: str = "20261027_markdown_images"
down_revision: Union[str, None] = "20260922_toolbox_attempts"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    conn = op.get_bind()
    inspector = inspect(conn)
    if "markdown_images" not in inspector.get_table_names():
        op.create_table(
            "markdown_images",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("filename", sa.String(), nullable=False),
            sa.Column("content_type", sa.String(), nullable=False),
            sa.Column("size_bytes", sa.Integer(), nullable=False),
            sa.Column("data", sa.LargeBinary(), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        )


def downgrade() -> None:
    conn = op.get_bind()
    inspector = inspect(conn)
    if "markdown_images" in inspector.get_table_names():
        op.drop_table("markdown_images")
