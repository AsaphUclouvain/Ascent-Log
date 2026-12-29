"""Fetch a problem from its source for the Add Problem page.

Browsers cannot read another site's pages, so the API fetches them and hands the raw
answer back; the page parses it (``frontend/src/lib/sources/``), with the same parser
that reads a page the user pastes when a fetch fails.

Only fixed hosts: every request is built here from the source and the slug, never from
a URL in the request, so this cannot be pointed at any other site.

- DataLemur: the question page's HTML (the question sits in its ``__NEXT_DATA__`` JSON).
- LeetCode: the public GraphQL endpoint, ``question(titleSlug)``. The problem page
  itself is behind a bot check, the GraphQL answer is not, and it is small.
"""
from __future__ import annotations

import json
import urllib.error
import urllib.request
from dataclasses import dataclass

from ..core import sources as source_rules

USER_AGENT = "Mozilla/5.0 (Ascent Log)"
TIMEOUT_S = 10
MAX_BYTES = 3_000_000

LEETCODE_GRAPHQL = "https://leetcode.com/graphql"
LEETCODE_QUERY = (
    "query question($titleSlug: String!) { question(titleSlug: $titleSlug) {"
    " questionFrontendId title titleSlug difficulty isPaidOnly content topicTags { name slug } } }"
)


class SourceFetchError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status
        self.message = message


@dataclass(frozen=True)
class SourcePage:
    url: str
    """What the source answered: page HTML (DataLemur) or GraphQL JSON (LeetCode)."""
    body: str


def _request(source: str, slug: str) -> urllib.request.Request:
    if source == source_rules.DATALEMUR:
        url = source_rules.canonical_url(source, slug)
        return urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "text/html"})
    if source == source_rules.LEETCODE:
        data = json.dumps({"query": LEETCODE_QUERY, "variables": {"titleSlug": slug}}).encode()
        return urllib.request.Request(
            LEETCODE_GRAPHQL,
            data=data,
            method="POST",
            headers={
                "User-Agent": USER_AGENT,
                "Content-Type": "application/json",
                "Accept": "application/json",
                "Referer": source_rules.canonical_url(source, slug),
            },
        )
    raise SourceFetchError(400, "Unknown source")


class _NoRedirectHandler(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise SourceFetchError(502, "Source redirected unexpectedly")


_OPENER = urllib.request.build_opener(_NoRedirectHandler())
_ORIG_URLOPEN = urllib.request.urlopen


def fetch(source: str, slug: str) -> SourcePage:
    """Fetch one problem from its source. Raises SourceFetchError with the status the
    API should answer: 400 unknown source, 404 no such problem, 502 the source failed."""
    if source not in source_rules.SOURCES_BY_SLUG:
        raise SourceFetchError(400, "Unknown source")
    slug = slug.lower()
    name = source_rules.SOURCES_BY_SLUG[source].name
    opener = _OPENER.open if urllib.request.urlopen is _ORIG_URLOPEN else urllib.request.urlopen
    try:
        with opener(_request(source, slug), timeout=TIMEOUT_S) as resp:
            body = resp.read(MAX_BYTES).decode("utf-8", errors="replace")
    except SourceFetchError:
        raise
    except urllib.error.HTTPError as e:
        raise SourceFetchError(404 if e.code == 404 else 502, f"{name} answered {e.code}")
    except Exception:
        raise SourceFetchError(502, f"Could not reach {name}")
    return SourcePage(url=source_rules.canonical_url(source, slug), body=body)
