"""Problem groups: the study sets the session tabs and the filters show.

A group is a set of problems to work through: NeetCode 150, Blind 75, All SQL, Manual
entries. A problem can be in any number of groups. ``all`` is not a group: it is the
tab and filter that selects every problem.

Groups are not sources. Where a problem comes from (LeetCode, DataLemur) is its source
(``core/sources.py``); it never appears as a tab or a filter, and no group mirrors a
source. All SQL, for example, holds SQL problems from both LeetCode and DataLemur.

Groups are stored in ``groups`` + ``group_memberships``. Most groups are shared: the
same members for everyone (membership ``user_id`` is NULL). A per-user group (Manual
entries) keeps one set of members for each user (membership ``user_id`` is that user).

Users cannot create groups. To add one later, add a ``GroupSpec`` below and fill its
members (seed script or migration); the tabs and filters read the list from the API.
"""
from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Iterable, Optional

from fastapi import HTTPException
from sqlalchemy.orm import Query, Session

from . import sources as source_rules

ALL = "all"

NEETCODE_150 = "neetcode-150"
BLIND_75 = "blind-75"
ALL_SQL = "all-sql"
MANUAL_ENTRIES = "manual-entries"


@dataclass(frozen=True)
class GroupSpec:
    slug: str
    name: str
    per_user: bool = False


# Display order of the session tabs and filters, after "All".
GROUPS: tuple[GroupSpec, ...] = (
    GroupSpec(NEETCODE_150, "NeetCode 150"),
    GroupSpec(BLIND_75, "Blind 75"),
    GroupSpec(ALL_SQL, "All SQL"),
    GroupSpec(MANUAL_ENTRIES, "Manual entries", per_user=True),
)
GROUPS_BY_SLUG = {g.slug: g for g in GROUPS}

# Groups the mastery map doesn't offer. SQL problems have no algorithm patterns,
# and Manual entries is a mix of anything, so neither is a map of patterns (decision 82).
NOT_ON_MAP: frozenset[str] = frozenset({ALL_SQL, MANUAL_ENTRIES})

# Filter values from before groups. Old links and saved filters keep working.
LEGACY_SLUGS = {
    "daily": ALL,
    "leetcode-practice": ALL,
    "sql-practice": ALL_SQL,
}

# LeetCode tags its SQL problems with the "Database" topic.
LEETCODE_SQL_TAG = "Database"

BLIND_75_FILE = Path(__file__).resolve().parent.parent / "data" / "blind_75.json"


def blind_75_slugs() -> list[str]:
    return list(json.loads(BLIND_75_FILE.read_text())["leetcode_slugs"])


def normalize_slug(slug: Optional[str]) -> str:
    """Map an empty or legacy filter value onto a current one."""
    if not slug:
        return ALL
    return LEGACY_SLUGS.get(slug, slug)


def ensure_groups(db: Session) -> dict[str, int]:
    """Create any missing group rows from ``GROUPS``; return slug -> id. Does not commit."""
    from .. import models

    existing = {g.slug: g for g in db.query(models.Group).all()}
    for spec in GROUPS:
        if spec.slug not in existing:
            row = models.Group(slug=spec.slug, name=spec.name)
            db.add(row)
            existing[spec.slug] = row
    db.flush()
    return {slug: row.id for slug, row in existing.items()}


def _members_query(db: Session, group, user):
    from .. import models

    q = db.query(models.GroupMembership.problem_id).filter(models.GroupMembership.group_id == group.id)
    spec = GROUPS_BY_SLUG.get(group.slug)
    if spec is not None and spec.per_user:
        if user is None:
            return q.filter(False)
        return q.filter(models.GroupMembership.user_id == user.id)
    return q.filter(models.GroupMembership.user_id.is_(None))


def filter_by_group(query: Query, db: Session, user, slug: Optional[str]) -> Query:
    """Narrow a query over ``Problem`` to one group. ``all`` keeps every problem."""
    from .. import models

    slug = normalize_slug(slug)
    if slug == ALL:
        return query
    group = db.query(models.Group).filter(models.Group.slug == slug).first()
    if not group:
        raise HTTPException(404, f"Unknown group: {slug}")
    return query.filter(models.Problem.id.in_(_members_query(db, group, user)))


def _visible_memberships(user):
    """Memberships this user sees: shared ones and their own."""
    from sqlalchemy import or_

    from .. import models

    shared = models.GroupMembership.user_id.is_(None)
    return shared if user is None else or_(shared, models.GroupMembership.user_id == user.id)


def in_users_catalogue(db: Session, user):
    """A filter over ``Problem``: the problems this user can work through, i.e.
    members of a shared group or of one of the user's own groups. Unlike ``all``,
    it leaves out other users' manual entries."""
    from .. import models

    return models.Problem.id.in_(db.query(models.GroupMembership.problem_id).filter(_visible_memberships(user)))


def problem_ids_for_group(db: Session, user, slug: Optional[str]) -> list[int]:
    from .. import models

    return [row[0] for row in filter_by_group(db.query(models.Problem.id), db, user, slug).all()]


def groups_for(db: Session, user, problems: Iterable) -> dict[int, list[str]]:
    """The groups each problem is in, for this user, in ``GROUPS`` order."""
    from .. import models

    problems = list(problems)
    ids = [p.id for p in problems]
    if not ids:
        return {}
    result: dict[int, set[str]] = {pid: set() for pid in ids}
    visible = _visible_memberships(user)
    for pid, slug in (
        db.query(models.GroupMembership.problem_id, models.Group.slug)
        .join(models.Group, models.Group.id == models.GroupMembership.group_id)
        .filter(models.GroupMembership.problem_id.in_(ids), visible)
        .all()
    ):
        result[pid].add(slug)
    order = {g.slug: i for i, g in enumerate(GROUPS)}
    return {pid: sorted(s, key=lambda x: (order.get(x, len(order)), x)) for pid, s in result.items()}


def add_to_group(db: Session, problem_id: int, slug: str, user=None) -> bool:
    """Put a problem in a group (for one user when the group is per user).
    Returns False when it was already there. Does not commit."""
    from .. import models

    spec = GROUPS_BY_SLUG[slug]
    group_id = ensure_groups(db)[slug]
    user_id = user.id if spec.per_user else None
    q = db.query(models.GroupMembership).filter(
        models.GroupMembership.group_id == group_id,
        models.GroupMembership.problem_id == problem_id,
    )
    q = q.filter(models.GroupMembership.user_id == user_id) if user_id is not None else q.filter(
        models.GroupMembership.user_id.is_(None)
    )
    if q.first():
        return False
    db.add(models.GroupMembership(group_id=group_id, problem_id=problem_id, user_id=user_id))
    return True


def is_sql_problem(problem, datalemur_category: Optional[str] = None) -> bool:
    """Whether a problem belongs in All SQL: a LeetCode problem tagged Database, or a
    DataLemur question in its SQL category."""
    if problem.source == source_rules.DATALEMUR:
        if datalemur_category is not None:
            return datalemur_category.strip().lower() == "sql"
        return (problem.source_url or "").rsplit("/", 1)[-1].startswith("sql-")
    tags = problem.fetched_tags or []
    return LEETCODE_SQL_TAG in tags
