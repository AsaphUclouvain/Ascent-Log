"""Ranked, typo-tolerant problem search.

The search runs in Python over (id, title, slug) rows. The catalog is a few
thousand problems, so scoring every row takes a few milliseconds and works the
same on SQLite (tests) and Postgres (Neon) without extensions.

Every title gets a tier; a lower tier ranks first:

    0  exact       the whole title equals the query          "two sum"
    1  prefix      the title starts with the query           "two s"
    2  words       every query word starts a title word,     "sum two", "lin cyc"
                   in any order
    3  substring   every query word appears inside the       "ycle", "sum ii"
                   title, or the query appears with the
                   spaces removed ("twosum")
    4  typo        every query word is within a small        "palindorme", "lnked lsit"
                   Levenshtein distance of a title word
                   (or of the start of one); a swap of two
                   neighbouring letters counts as one edit

Inside a tier, results sort by fewer typos, then an earlier match, then a
shorter title, then the title alphabetically.

A problem whose title doesn't match but whose pattern does ("two pointers",
"sliding win") comes after every title match, in the PATTERN tier. A pattern
name must match exactly, by its start or by word starts: no typos, so "help"
doesn't list every Heap problem. See docs/DECISIONS.md (Search, 30 and 83).
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from functools import lru_cache
from typing import Iterable, Optional, Sequence

_NON_ALNUM = re.compile(r"[^a-z0-9]+")

EXACT, PREFIX, WORDS, SUBSTRING, TYPO, PATTERN = range(6)


@lru_cache(maxsize=20_000)
def normalize(text: Optional[str]) -> str:
    """Lowercase, turn every run of punctuation or spaces into one space."""
    if not text:
        return ""
    return _NON_ALNUM.sub(" ", text.lower()).strip()


def max_typos(word: str) -> int:
    """How many edits a query word may be off by. Short words must be exact,
    otherwise "sum" would match "sub", "gas" would match "has", and so on."""
    n = len(word)
    if n < 4:
        return 0
    if n < 8:
        return 1
    return 2


def levenshtein(a: str, b: str, limit: int) -> int:
    """Levenshtein distance between a and b: insert, delete and substitute
    each cost 1. Swapping two neighbouring letters ("lsit" for "list") also
    costs 1 instead of 2, because it is the most common typo (this is the
    "optimal string alignment" form of Levenshtein).

    Stops early and returns limit + 1 as soon as the distance must be above
    limit, which keeps the scan over thousands of titles cheap.
    """
    if a == b:
        return 0
    if abs(len(a) - len(b)) > limit:
        return limit + 1
    if len(a) < len(b):
        a, b = b, a
    before: list[int] = []
    previous = list(range(len(b) + 1))
    previous_min = 0
    for i, ca in enumerate(a, 1):
        current = [i]
        row_min = i
        for j, cb in enumerate(b, 1):
            cost = 0 if ca == cb else 1
            value = min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost)
            if i > 1 and j > 1 and ca == b[j - 2] and a[i - 2] == cb:
                value = min(value, before[j - 2] + 1)
            current.append(value)
            if value < row_min:
                row_min = value
        # A later cell comes from this row, or from the row before it plus a
        # swap, so once both rows are over the limit the answer is too.
        if row_min > limit and previous_min > limit:
            return limit + 1
        before, previous, previous_min = previous, current, row_min
    return min(previous[-1], limit + 1)


@lru_cache(maxsize=200_000)
def _typos_to_word(token: str, word: str) -> int:
    """Fewest edits that turn token into word, or into the start of word (so a
    half-typed word with a typo still matches). Above max_typos(token) means
    no match. Cached: titles share most of their words, so the same pair comes
    up again and again while scanning the catalog."""
    limit = max_typos(token)
    d = levenshtein(token, word, limit)
    if d > 0 and len(word) > len(token):
        # Compare with starts one letter shorter and longer too, for a missing
        # or extra letter.
        for cut in (len(token) - 1, len(token), len(token) + 1):
            if 0 < cut < len(word):
                d = min(d, levenshtein(token, word[:cut], limit))
    return d


def _word_typos(token: str, words: Sequence[str]) -> Optional[int]:
    """Fewest edits from token to any title word, or None when all are too far."""
    limit = max_typos(token)
    if limit == 0:
        return None
    best = min((_typos_to_word(token, w) for w in words), default=limit + 1)
    return best if best <= limit else None


@dataclass(frozen=True)
class Match:
    tier: int
    typos: int
    position: int


def score(query: str, title: str, slug: Optional[str] = None) -> Optional[Match]:
    """Score one problem against an already normalized query. None = no match."""
    tokens = query.split()
    if not tokens:
        return None
    t = normalize(title)
    words = t.split()
    slug_words = [w for w in normalize(slug).split() if w not in words]
    all_words = words + slug_words

    if t == query or (slug and normalize(slug) == query):
        return Match(EXACT, 0, 0)
    if t.startswith(query):
        return Match(PREFIX, 0, 0)

    positions = []
    for token in tokens:
        idx = next((i for i, w in enumerate(all_words) if w.startswith(token)), None)
        if idx is None:
            break
        positions.append(idx)
    else:
        return Match(WORDS, 0, min(positions))

    haystack = t + " " + " ".join(slug_words)
    compact_q = query.replace(" ", "")
    compact_t = t.replace(" ", "")
    if len(compact_q) >= 3 and compact_q in compact_t:
        return Match(SUBSTRING, 0, compact_t.index(compact_q))
    if all(token in haystack for token in tokens):
        return Match(SUBSTRING, 0, min(haystack.index(tok) for tok in tokens))

    total = 0
    for token in tokens:
        if any(w.startswith(token) for w in all_words) or (len(token) >= 3 and token in haystack):
            continue
        d = _word_typos(token, all_words)
        if d is None:
            return None
        total += d
    return Match(TYPO, total, 0)


def pattern_score(query: str, patterns: Optional[Iterable[str]]) -> Optional[int]:
    """The best tier (EXACT, PREFIX or WORDS) at which an already normalized query
    matches one of a problem's pattern names, or None."""
    tiers = [m.tier for m in (score(query, p) for p in patterns or [] if p) if m and m.tier <= WORDS]
    return min(tiers, default=None)


def has_pattern(patterns: Optional[Iterable[str]], pattern: str) -> bool:
    """Whether a problem's patterns include ``pattern``, ignoring case and punctuation."""
    key = normalize(pattern)
    return any(normalize(p) == key for p in patterns or [])


def rank(query: str, rows: Iterable[tuple]) -> list[int]:
    """Return the ids of rows (id, title, slug, patterns) that match query, best
    first. Title matches come first; then problems matched only by a pattern name."""
    q = normalize(query)
    if not q:
        return []
    scored = []
    for pid, title, slug, *rest in rows:
        title = title or ""
        m = score(q, title, slug)
        if m is not None:
            scored.append((m.tier, m.typos, m.position, len(title), title.lower(), pid))
        elif rest and (tier := pattern_score(q, rest[0])) is not None:
            scored.append((PATTERN, tier, 0, len(title), title.lower(), pid))
    scored.sort()
    return [row[-1] for row in scored]
