"""Links between an attempt's optimized explanation and its code (the walkthrough).

A link ties one span of the explanation, ``notes[start:end]`` (the raw markdown the
user typed), to a set of code lines (1-based, not necessarily next to each other).
``quote`` is the span's text when the link was made: it proves the indexes still
point at the same words and lets a link follow its words when the text is edited.
Spans never overlap; a line can sit in any number of links.

The frontend has the same rules in ``lib/codeLinks.ts`` (it has to show the
result while you edit); this module is the authority for what gets stored.
"""
from typing import Iterable, List, Optional

MAX_LINKS = 200
MAX_LINES_PER_LINK = 500


class CodeLinkError(ValueError):
    pass


def line_count(code: Optional[str]) -> int:
    return len(code.split("\n")) if code else 0


def _as_dict(link) -> dict:
    return link.model_dump() if hasattr(link, "model_dump") else dict(link)


def validate_links(links: Iterable, notes: Optional[str], code: Optional[str]) -> List[dict]:
    """Check links sent by the client against the text they belong to.
    Returns them sorted by start, each with sorted unique lines. Raises CodeLinkError."""
    notes = notes or ""
    n_lines = line_count(code)
    out: List[dict] = []
    for raw in links or []:
        link = _as_dict(raw)
        start, end, quote = link["start"], link["end"], link["quote"]
        if not (0 <= start < end <= len(notes)):
            raise CodeLinkError(f"Link {start}-{end} is outside the explanation.")
        if notes[start:end] != quote:
            raise CodeLinkError(f"Link {start}-{end} does not match the explanation's text.")
        lines = sorted(set(link["lines"]))
        if not lines or lines[0] < 1 or lines[-1] > n_lines:
            raise CodeLinkError(f"Link {start}-{end} points at lines outside the code.")
        out.append({"start": start, "end": end, "quote": quote, "lines": lines})
    if len(out) > MAX_LINKS:
        raise CodeLinkError(f"At most {MAX_LINKS} links per attempt.")
    out.sort(key=lambda l: l["start"])
    for a, b in zip(out, out[1:]):
        if b["start"] < a["end"]:
            raise CodeLinkError("Two linked spans of the explanation overlap.")
    return out


def _occurrences(text: str, quote: str) -> List[int]:
    found, i = [], text.find(quote)
    while i != -1:
        found.append(i)
        i = text.find(quote, i + 1)
    return found


def reanchor_links(links: Optional[Iterable], notes: Optional[str], code: Optional[str]) -> List[dict]:
    """Stored links after the explanation or the code changed.

    A span whose words are still at its indexes stays. Otherwise it moves to the
    copy of its words nearest its old start that overlaps no other span; with no
    such copy it is dropped. Lines past the end of the code are dropped, and a
    link left with no line is dropped."""
    notes = notes or ""
    n_lines = line_count(code)
    candidates = []
    for raw in links or []:
        link = _as_dict(raw)
        lines = sorted({n for n in link.get("lines") or [] if 1 <= n <= n_lines})
        quote = link.get("quote") or ""
        if lines and quote:
            candidates.append({**link, "lines": lines, "quote": quote})
    kept: List[dict] = []

    def free(start: int, end: int) -> bool:
        return all(end <= k["start"] or start >= k["end"] for k in kept)

    # Links still in place claim their spans first, so a moved one cannot take them.
    moved = []
    for link in candidates:
        s, e = link["start"], link["end"]
        if notes[s:e] == link["quote"] and free(s, e):
            kept.append({"start": s, "end": e, "quote": link["quote"], "lines": link["lines"]})
        else:
            moved.append(link)
    for link in moved:
        q = link["quote"]
        spots = [i for i in _occurrences(notes, q) if free(i, i + len(q))]
        if spots:
            s = min(spots, key=lambda i: abs(i - link["start"]))
            kept.append({"start": s, "end": s + len(q), "quote": q, "lines": link["lines"]})
    kept.sort(key=lambda l: l["start"])
    return kept
