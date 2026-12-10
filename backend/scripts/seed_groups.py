"""Fill the shared groups from the problems in the database.

- NeetCode 150: the 150 slugs in backfill_kaggle_leetcode_problems.NEETCODE_150_PATTERNS
- Blind 75:     the 75 slugs in app/data/blind_75.json
- All SQL:      LeetCode problems tagged Database and DataLemur SQL questions

Manual entries is per user and filled only by the Add Problem page.
Safe to run again: it only adds memberships that are missing.

    python -m scripts.seed_groups
"""
from __future__ import annotations

import os as _os
import sys as _sys

_sys.path.insert(0, _os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))))

from app import models  # noqa: E402
from app.core import groups as group_rules  # noqa: E402


def fill_shared_groups(db, neetcode_150_slugs=None) -> dict[str, int]:
    """Add missing shared memberships; return how many were added per group. Commits."""
    if neetcode_150_slugs is None:
        from scripts.backfill_kaggle_leetcode_problems import NEETCODE_150_PATTERNS

        neetcode_150_slugs = set(NEETCODE_150_PATTERNS)
    group_rules.ensure_groups(db)
    by_slug = {p.leetcode_slug: p for p in db.query(models.Problem).filter(models.Problem.leetcode_slug.isnot(None))}
    added = {group_rules.NEETCODE_150: 0, group_rules.BLIND_75: 0, group_rules.ALL_SQL: 0}

    for slug in neetcode_150_slugs:
        if slug in by_slug and group_rules.add_to_group(db, by_slug[slug].id, group_rules.NEETCODE_150):
            added[group_rules.NEETCODE_150] += 1
    for slug in group_rules.blind_75_slugs():
        if slug in by_slug and group_rules.add_to_group(db, by_slug[slug].id, group_rules.BLIND_75):
            added[group_rules.BLIND_75] += 1
    for problem in db.query(models.Problem).all():
        if group_rules.is_sql_problem(problem) and group_rules.add_to_group(db, problem.id, group_rules.ALL_SQL):
            added[group_rules.ALL_SQL] += 1
    db.commit()
    return added


if __name__ == "__main__":
    from app.core.database import SessionLocal

    session = SessionLocal()
    try:
        print(fill_shared_groups(session))
    finally:
        session.close()
