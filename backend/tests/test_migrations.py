"""Alembic history stays one line: Render runs `alembic upgrade head` on every
deploy, and two heads (two branches each adding a migration on the same parent)
make that command fail. When this fails after a merge, point the newer
migration's `down_revision` at the other head."""

import os

from alembic.config import Config
from alembic.script import ScriptDirectory

BACKEND = os.path.join(os.path.dirname(__file__), "..")


def test_migrations_have_one_head():
    config = Config(os.path.join(BACKEND, "alembic.ini"))
    config.set_main_option("script_location", os.path.join(BACKEND, "alembic"))
    heads = ScriptDirectory.from_config(config).get_heads()
    assert len(heads) == 1, f"Several alembic heads: {heads}"
