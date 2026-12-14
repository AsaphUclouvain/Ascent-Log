"""Problem sources: the site a problem comes from.

Every problem has exactly one source, stored in ``problems.source``. The user picks it
on the Add Problem page, and that is the only place sources appear: they are never
session tabs and never filters. Study sets such as NeetCode 150 are groups, a separate
idea (see ``core/groups.py`` and docs/DECISIONS.md).

To add a source later (HackerRank, ...): add one entry to ``SOURCES``, a URL pattern in
``canonical_url`` and a parser on the Add Problem page.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Optional
from urllib.parse import urlparse

LEETCODE = "leetcode"
DATALEMUR = "datalemur"


@dataclass(frozen=True)
class Source:
    slug: str
    name: str
    host: str
    # The path segment before the problem's name: /problems/two-sum, /questions/...
    path_marker: str


SOURCES: tuple[Source, ...] = (
    Source(LEETCODE, "LeetCode", "leetcode.com", "problems"),
    Source(DATALEMUR, "DataLemur", "datalemur.com", "questions"),
)
SOURCES_BY_SLUG = {s.slug: s for s in SOURCES}


def _parse(url: str):
    raw = url.strip()
    if "://" not in raw:
        raw = "https://" + raw
    return urlparse(raw)


def source_from_url(url: Optional[str]) -> Optional[str]:
    """Which source a problem URL belongs to, or None for any other site."""
    if not url:
        return None
    host = (_parse(url).hostname or "").lower()
    for source in SOURCES:
        if host == source.host or host.endswith("." + source.host):
            return source.slug
    return None


# A problem's name in its URL. The page's own copy is in frontend/src/lib/sources/index.ts.
PROBLEM_SLUG = re.compile(r"^[a-z0-9-]{1,120}$")


def slug_from_url(url: str) -> str:
    """The problem's name in a URL of a known source: ``two-sum`` for
    ``leetcode.com/problems/two-sum/description/?envType=...``. Only the segment right
    after the source's marker (/problems/, /questions/) counts; any other URL gives ""."""
    source = SOURCES_BY_SLUG.get(source_from_url(url) or "")
    if not source:
        return ""
    parts = [p for p in _parse(url).path.split("/") if p]
    if source.path_marker not in parts:
        return ""
    at = parts.index(source.path_marker) + 1
    slug = parts[at].lower() if at < len(parts) else ""
    return slug if PROBLEM_SLUG.match(slug) else ""


def canonical_url(source: str, slug: str) -> str:
    """The root link of a problem, the form its own site links to (checked on both sites,
    see docs/DECISIONS.md): LeetCode keeps a trailing slash, DataLemur has none (it
    redirects the slash form to this one)."""
    if source == LEETCODE:
        return f"https://leetcode.com/problems/{slug}/"
    if source == DATALEMUR:
        return f"https://datalemur.com/questions/{slug}"
    raise ValueError(source)


def canonicalize(url: Optional[str]) -> Optional[str]:
    """The root link for any link to a problem page (``/description``, ``/solutions/...``,
    queries and fragments dropped), or None when it is not one."""
    source = source_from_url(url)
    slug = slug_from_url(url) if source else ""
    return canonical_url(source, slug) if slug else None
