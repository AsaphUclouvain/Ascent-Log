"""Problem sources and groups replace problem lists.

Revision ID: 20261211_problem_sources
Revises: 20261210_pattern_map_progress

Before: every problem sat in a "problem list": NeetCode 150, LeetCode Practice or SQL
Practice. After, two separate ideas (see docs/DECISIONS.md and app/core/labels.py):

- source: the site a problem comes from, one per problem (problems.source,
  problems.source_url). Filled here from each problem's URL.
- group: a study set a problem can belong to, any number per problem (groups,
  group_memberships). The session tabs and filters show All + the groups; sources
  are never tabs or filters. Groups created here:
    NeetCode 150    copied from the old list, its 150 problems unchanged
    Blind 75        from app/data/blind_75.json (NeetCode's own data file)
    All SQL         LeetCode problems tagged Database, DataLemur SQL questions,
                    and the old SQL Practice list
    Manual entries  per user: problems that user added on the Add Problem page

Then:
- the "leetcode-practice" list is dropped (every problem is under All), the
  "sql-practice" list goes into All SQL, and problem_lists / problem_list_memberships
  are dropped. No problem and no
  attempt is deleted.
- attempt modes name the session tab, now All or a group: neetcode_learning ->
  neetcode-150, daily_recognition -> all, sql_practice -> all-sql.
- pattern_map_progress.list_slug becomes filter_slug, and saved rings under the old
  list slugs move to All and All SQL.

Idempotent like the earlier revisions: every step checks before it changes anything,
and a fresh database (whose base revision already built every table from the models)
skips the copy steps.
"""
from typing import Sequence, Union

from alembic import op
import json
from pathlib import Path

import sqlalchemy as sa
from sqlalchemy import inspect

revision: str = "20261211_problem_sources"
down_revision: Union[str, None] = "20261210_pattern_map_progress"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

# Old list slug -> the filter that replaces it on saved mastery-map rings.
OLD_LISTS = {"leetcode-practice": "all", "sql-practice": "all-sql"}


def _add_sources(bind) -> None:
    inspector = inspect(bind)
    columns = {c["name"] for c in inspector.get_columns("problems")}
    with op.batch_alter_table("problems") as batch:
        if "source" not in columns:
            batch.add_column(sa.Column("source", sa.String(), nullable=True))
        if "source_url" not in columns:
            batch.add_column(sa.Column("source_url", sa.String(), nullable=True))
    indexes = {i["name"] for i in inspect(bind).get_indexes("problems")}
    if "ix_problems_source" not in indexes:
        op.create_index("ix_problems_source", "problems", ["source"])
    if "ix_problems_source_url" not in indexes:
        op.create_index("ix_problems_source_url", "problems", ["source_url"])

    # A DataLemur problem added before sources kept its URL in leetcode_url.
    bind.execute(sa.text(
        "UPDATE problems SET source = 'datalemur', source_url = leetcode_url, leetcode_url = NULL "
        "WHERE source IS NULL AND lower(leetcode_url) LIKE '%datalemur.com%'"
    ))
    bind.execute(sa.text(
        "UPDATE problems SET source = 'leetcode', source_url = leetcode_url "
        "WHERE source IS NULL AND (leetcode_slug IS NOT NULL OR lower(leetcode_url) LIKE '%leetcode.com%')"
    ))


GROUPS = (
    ("neetcode-150", "NeetCode 150"),
    ("blind-75", "Blind 75"),
    ("all-sql", "All SQL"),
    ("manual-entries", "Manual entries"),
)
BLIND_75_FILE = Path(__file__).resolve().parents[2] / "app" / "data" / "blind_75.json"


def _group_id(bind, slug):
    return bind.execute(sa.text("SELECT id FROM groups WHERE slug = :s"), {"s": slug}).scalar()


def _add_members(bind, group_slug, select_problem_ids_sql, params=None):
    """Insert shared memberships (user_id NULL) for the problem ids the SQL selects,
    skipping the ones already there."""
    gid = _group_id(bind, group_slug)
    bind.execute(sa.text(
        "INSERT INTO group_memberships (problem_id, group_id, user_id) "
        f"SELECT DISTINCT p.pid, :gid, CAST(NULL AS INTEGER) FROM ({select_problem_ids_sql}) p "
        "WHERE NOT EXISTS (SELECT 1 FROM group_memberships x "
        " WHERE x.problem_id = p.pid AND x.group_id = :gid AND x.user_id IS NULL)"
    ), {"gid": gid, **(params or {})})


def _lists_to_groups(bind) -> None:
    tables = set(inspect(bind).get_table_names())
    if "groups" not in tables:
        op.create_table(
            "groups",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("name", sa.String(), nullable=False),
            sa.Column("slug", sa.String(), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        )
        op.create_index("ix_groups_slug", "groups", ["slug"], unique=True)
        op.create_index("ix_groups_id", "groups", ["id"])
    if "group_memberships" not in tables:
        op.create_table(
            "group_memberships",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("problem_id", sa.Integer(), sa.ForeignKey("problems.id", ondelete="CASCADE"), nullable=False),
            sa.Column("group_id", sa.Integer(), sa.ForeignKey("groups.id", ondelete="CASCADE"), nullable=False),
            sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=True),
            sa.Column("added_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
            sa.UniqueConstraint("group_id", "problem_id", "user_id", name="uq_group_membership"),
        )
        op.create_index("ix_group_memberships_problem_id", "group_memberships", ["problem_id"])
        op.create_index("ix_group_memberships_group_id", "group_memberships", ["group_id"])
        op.create_index("ix_group_memberships_user_id", "group_memberships", ["user_id"])

    for slug, name in GROUPS:
        if _group_id(bind, slug) is None:
            bind.execute(sa.text("INSERT INTO groups (slug, name) VALUES (:s, :n)"), {"s": slug, "n": name})

    tables = set(inspect(bind).get_table_names())
    has_lists = "problem_lists" in tables and "problem_list_memberships" in tables

    # NeetCode 150: copied from the old list, member for member.
    if has_lists:
        _add_members(bind, "neetcode-150",
            "SELECT m.problem_id AS pid FROM problem_list_memberships m "
            "JOIN problem_lists l ON l.id = m.list_id WHERE l.slug = 'neetcode-150'")

    # Blind 75: the 75 LeetCode slugs from app/data/blind_75.json that are in the database.
    slugs = json.loads(BLIND_75_FILE.read_text())["leetcode_slugs"]
    for slug in slugs:
        _add_members(bind, "blind-75",
            "SELECT id AS pid FROM problems WHERE leetcode_slug = :slug "
            "OR leetcode_url = :url OR source_url = :url",
            {"slug": slug, "url": f"https://leetcode.com/problems/{slug}/"})

    # All SQL: LeetCode problems tagged Database, DataLemur SQL questions,
    # and whatever the old SQL Practice list held.
    _add_members(bind, "all-sql",
        "SELECT id AS pid FROM problems WHERE CAST(fetched_tags AS TEXT) LIKE '%\"Database\"%' "
        "OR (source = 'datalemur' AND source_url LIKE '%/questions/sql-%')")
    if has_lists:
        _add_members(bind, "all-sql",
            "SELECT m.problem_id AS pid FROM problem_list_memberships m "
            "JOIN problem_lists l ON l.id = m.list_id WHERE l.slug = 'sql-practice'")

    # Manual entries (per user): problems added through the old manual-entry page,
    # for each user who has logged an attempt on them.
    gid = _group_id(bind, "manual-entries")
    bind.execute(sa.text(
        "INSERT INTO group_memberships (problem_id, group_id, user_id) "
        "SELECT DISTINCT a.problem_id, :gid, a.user_id FROM attempts a "
        "JOIN problems p ON p.id = a.problem_id "
        "WHERE p.fetch_source LIKE 'manual%' AND a.user_id IS NOT NULL "
        "AND NOT EXISTS (SELECT 1 FROM group_memberships x WHERE x.problem_id = a.problem_id "
        " AND x.group_id = :gid AND x.user_id = a.user_id)"
    ), {"gid": gid})

    if has_lists:
        op.drop_table("problem_list_memberships")
        op.drop_table("problem_lists")


def _map_progress(bind) -> None:
    inspector = inspect(bind)
    if "pattern_map_progress" not in inspector.get_table_names():
        return
    columns = {c["name"] for c in inspector.get_columns("pattern_map_progress")}
    if "list_slug" in columns and "filter_slug" not in columns:
        with op.batch_alter_table("pattern_map_progress") as batch:
            batch.alter_column("list_slug", new_column_name="filter_slug", existing_type=sa.String(), existing_nullable=False)
    for old, new in OLD_LISTS.items():
        # When a user already has a ring under the new slug, keep the higher one.
        bind.execute(sa.text(
            "DELETE FROM pattern_map_progress WHERE filter_slug = :old AND EXISTS ("
            " SELECT 1 FROM pattern_map_progress n WHERE n.filter_slug = :new"
            " AND n.user_id = pattern_map_progress.user_id AND n.pattern = pattern_map_progress.pattern"
            " AND n.ring_index >= pattern_map_progress.ring_index)"
        ), {"old": old, "new": new})
        bind.execute(sa.text(
            "DELETE FROM pattern_map_progress WHERE filter_slug = :new AND EXISTS ("
            " SELECT 1 FROM pattern_map_progress o WHERE o.filter_slug = :old"
            " AND o.user_id = pattern_map_progress.user_id AND o.pattern = pattern_map_progress.pattern)"
        ), {"old": old, "new": new})
        bind.execute(sa.text(
            "UPDATE pattern_map_progress SET filter_slug = :new WHERE filter_slug = :old"
        ), {"old": old, "new": new})


def upgrade() -> None:
    bind = op.get_bind()
    _add_sources(bind)
    _lists_to_groups(bind)
    # Attempt modes name the session tab, which is now All or a group.
    for old, new in (("neetcode_learning", "neetcode-150"), ("daily_recognition", "all"), ("sql_practice", "all-sql")):
        bind.execute(sa.text("UPDATE attempts SET mode = :new WHERE mode = :old"), {"old": old, "new": new})
    _map_progress(bind)


def downgrade() -> None:
    """Best effort: brings back problem_lists with the groups and both source lists."""
    bind = op.get_bind()
    inspector = inspect(bind)
    tables = set(inspector.get_table_names())
    for new, old in (("neetcode-150", "neetcode_learning"), ("all", "daily_recognition"), ("all-sql", "sql_practice"),
                     ("blind-75", "neetcode_learning"), ("manual-entries", "daily_recognition")):
        bind.execute(sa.text("UPDATE attempts SET mode = :old WHERE mode = :new"), {"old": old, "new": new})

    if "problem_lists" not in tables:
        op.create_table(
            "problem_lists",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("name", sa.String(), nullable=False),
            sa.Column("slug", sa.String(), nullable=False, unique=True),
            sa.Column("is_curated", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        )
        op.create_table(
            "problem_list_memberships",
            sa.Column("problem_id", sa.Integer(), sa.ForeignKey("problems.id", ondelete="CASCADE"), primary_key=True),
            sa.Column("list_id", sa.Integer(), sa.ForeignKey("problem_lists.id", ondelete="CASCADE"), primary_key=True),
            sa.Column("added_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        )
    if "groups" in tables:
        bind.execute(sa.text(
            "INSERT INTO problem_lists (name, slug, is_curated, created_at) "
            "SELECT name, slug, :t, created_at FROM groups WHERE slug = 'neetcode-150'"
        ), {"t": True})
        bind.execute(sa.text(
            "INSERT INTO problem_list_memberships (problem_id, list_id, added_at) "
            "SELECT m.problem_id, l.id, m.added_at FROM group_memberships m "
            "JOIN groups g ON g.id = m.group_id JOIN problem_lists l ON l.slug = g.slug "
            "WHERE m.user_id IS NULL"
        ))
        op.drop_table("group_memberships")
        op.drop_table("groups")
    for slug, name, source in (("leetcode-practice", "LeetCode Practice", "leetcode"), ("sql-practice", "SQL Practice", "datalemur")):
        bind.execute(sa.text("INSERT INTO problem_lists (name, slug, is_curated) VALUES (:n, :s, :t)"), {"n": name, "s": slug, "t": False})
        bind.execute(sa.text(
            "INSERT INTO problem_list_memberships (problem_id, list_id) "
            "SELECT p.id, l.id FROM problems p JOIN problem_lists l ON l.slug = :s "
            "WHERE p.source = :src AND p.id NOT IN (SELECT problem_id FROM problem_list_memberships)"
        ), {"s": slug, "src": source})

    columns = {c["name"] for c in inspector.get_columns("pattern_map_progress")} if "pattern_map_progress" in tables else set()
    if "filter_slug" in columns:
        bind.execute(sa.text("UPDATE pattern_map_progress SET filter_slug = 'sql-practice' WHERE filter_slug = 'all-sql'"))
        bind.execute(sa.text("DELETE FROM pattern_map_progress WHERE filter_slug IN ('blind-75', 'manual-entries')"))
        with op.batch_alter_table("pattern_map_progress") as batch:
            batch.alter_column("filter_slug", new_column_name="list_slug", existing_type=sa.String(), existing_nullable=False)

    bind.execute(sa.text(
        "UPDATE problems SET leetcode_url = source_url WHERE source = 'datalemur' AND leetcode_url IS NULL"
    ))
    indexes = {i["name"] for i in inspector.get_indexes("problems")}
    for name in ("ix_problems_source", "ix_problems_source_url"):
        if name in indexes:
            op.drop_index(name, table_name="problems")
    with op.batch_alter_table("problems") as batch:
        batch.drop_column("source_url")
        batch.drop_column("source")
