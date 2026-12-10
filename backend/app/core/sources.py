"""Problem sources: the site a problem comes from.

Every problem has exactly one source, stored in ``problems.source``. The user picks it
on the Add Problem page, and that is the only place sources appear: they are never
session tabs and never filters. Study sets such as NeetCode 150 are groups, a separate
idea (see ``core/groups.py`` and docs/DECISIONS.md).

To add a source later (HackerRank, ...): add one entry to ``SOURCES``, a URL pattern in
``canonical_url`` and a parser on the Add Problem page.
"""
from __future__ import annotations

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


SOURCES: tuple[Source, ...] = (
    Source(LEETCODE, "LeetCode", "leetcode.com"),
    Source(DATALEMUR, "DataLemur", "datalemur.com"),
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


def slug_from_url(url: str) -> str:
    """The problem's name in its URL: ``two-sum`` for ``.../problems/two-sum/description/``."""
    parts = [p for p in _parse(url).path.split("/") if p]
    for marker in ("problems", "questions"):
        if marker in parts and parts.index(marker) + 1 < len(parts):
            return parts[parts.index(marker) + 1]
    return parts[-1] if parts else ""


def canonical_url(source: str, slug: str) -> str:
    if source == LEETCODE:
        return f"https://leetcode.com/problems/{slug}/"
    if source == DATALEMUR:
        return f"https://datalemur.com/questions/{slug}"
    raise ValueError(source)
