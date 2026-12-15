"""Links between an attempt's optimized explanation and its code (the walkthrough).

A link ties one span of the explanation, ``notes[start:end]`` (the raw markdown the
user typed), to whole code lines (``lines``, 1-based, not necessarily next to each
other) and/or exact pieces of the code (``ranges``: ``code[start:end]``, any run of
characters: a variable, part of a line, several lines). A link needs at least one
of the two. ``quote`` is the text when the link was made: it proves the indexes still
point at the same words and lets a link follow its words when the text is edited.
A code range also keeps up to ``CONTEXT`` characters on each side (``before`` /
``after``) so that, when the code changes, it moves only to a copy of its text in
the same surroundings, never to some other ``i`` (decision 93).
Explanation spans never overlap; a line or a code range can sit in any number of links.

Every index counts UTF-16 code units, the way the browser counts a string, so an
emoji before a link moves it by 2 on both sides (``_Text``).

The frontend has the same rules in ``lib/codeLinks.ts`` (it has to show the
result while you edit); this module is the authority for what gets stored.
"""
from typing import Callable, Iterable, List, Optional

MAX_LINKS = 200
MAX_LINES_PER_LINK = 500
MAX_RANGES_PER_LINK = 50
CONTEXT = 16


class CodeLinkError(ValueError):
    pass


class _Text:
    """A string indexed in UTF-16 code units, like a JavaScript string."""

    def __init__(self, text: Optional[str]):
        self.raw = (text or "").encode("utf-16-le", "surrogatepass")

    def __len__(self) -> int:
        return len(self.raw) // 2

    def slice(self, start: int, end: int) -> Optional[str]:
        """text[start:end], or None when a cut falls inside an emoji's pair."""
        start, end = max(0, min(start, len(self))), max(0, min(end, len(self)))
        try:
            return self.raw[2 * start:2 * max(start, end)].decode("utf-16-le")
        except UnicodeDecodeError:
            return None

    def occurrences(self, quote: str) -> List[int]:
        q = quote.encode("utf-16-le", "surrogatepass")
        found, i = [], self.raw.find(q)
        while i != -1:
            if i % 2 == 0:
                found.append(i // 2)
            i = self.raw.find(q, i + 1)
        return found


def _units(text: str) -> int:
    return len(text.encode("utf-16-le", "surrogatepass")) // 2


def line_count(code: Optional[str]) -> int:
    return len(code.split("\n")) if code else 0


def _as_dict(link) -> dict:
    return link.model_dump() if hasattr(link, "model_dump") else dict(link)


def _code_range(code: _Text, start: int, end: int) -> dict:
    return {
        "start": start,
        "end": end,
        "quote": code.slice(start, end),
        "before": code.slice(max(0, start - CONTEXT), start) or "",
        "after": code.slice(end, end + CONTEXT) or "",
    }


def code_range(code: Optional[str], start: int, end: int) -> dict:
    """A code range with its text and surroundings, as stored."""
    return _code_range(_Text(code), start, end)


def _checked_ranges(raw_ranges, code: _Text, label: str) -> List[dict]:
    """A link's code ranges checked against the code, sorted, with their context
    taken from the code itself (the client's is ignored)."""
    out = []
    for raw in raw_ranges or []:
        r = _as_dict(raw)
        s, e = r["start"], r["end"]
        if not (0 <= s < e <= len(code)):
            raise CodeLinkError(f"Link {label} points at code outside the code.")
        if code.slice(s, e) != r["quote"]:
            raise CodeLinkError(f"Link {label} does not match the code's text.")
        out.append(_code_range(code, s, e))
    out.sort(key=lambda r: (r["start"], r["end"]))
    for a, b in zip(out, out[1:]):
        if b["start"] < a["end"]:
            raise CodeLinkError(f"Link {label} has two code pieces that overlap.")
    return out


def validate_links(links: Iterable, notes: Optional[str], code: Optional[str]) -> List[dict]:
    """Check links sent by the client against the text they belong to.
    Returns them sorted by start, each with sorted unique lines and sorted
    code ranges. Raises CodeLinkError."""
    text, src = _Text(notes), _Text(code)
    n_lines = line_count(code)
    out: List[dict] = []
    for raw in links or []:
        link = _as_dict(raw)
        start, end, quote = link["start"], link["end"], link["quote"]
        label = f"{start}-{end}"
        if not (0 <= start < end <= len(text)):
            raise CodeLinkError(f"Link {label} is outside the explanation.")
        if text.slice(start, end) != quote:
            raise CodeLinkError(f"Link {label} does not match the explanation's text.")
        lines = sorted(set(link.get("lines") or []))
        if lines and (lines[0] < 1 or lines[-1] > n_lines):
            raise CodeLinkError(f"Link {label} points at lines outside the code.")
        ranges = _checked_ranges(link.get("ranges"), src, label)
        if not lines and not ranges:
            raise CodeLinkError(f"Link {label} points at no code.")
        out.append({"start": start, "end": end, "quote": quote, "lines": lines, "ranges": ranges})
    if len(out) > MAX_LINKS:
        raise CodeLinkError(f"At most {MAX_LINKS} links per attempt.")
    out.sort(key=lambda l: l["start"])
    for a, b in zip(out, out[1:]):
        if b["start"] < a["end"]:
            raise CodeLinkError("Two linked spans of the explanation overlap.")
    return out


def _reanchor_range(r: dict, code: _Text) -> Optional[dict]:
    quote = r.get("quote") or ""
    if not quote:
        return None
    n = _units(quote)
    old = r.get("start", -1)
    before, after = r.get("before") or "", r.get("after") or ""
    spots = code.occurrences(quote)

    def has_before(i: int) -> bool:
        return code.slice(i - _units(before), i) == before if i >= _units(before) else False

    def has_after(i: int) -> bool:
        return code.slice(i + n, i + n + _units(after)) == after if i + n + _units(after) <= len(code) else False

    tests: List[Callable[[int], bool]] = [
        lambda i: has_before(i) and has_after(i),
        lambda i: has_before(i) or has_after(i),
    ]
    for test in tests:
        hits = [i for i in spots if test(i)]
        if len(hits) == 1 or old in hits:
            at = hits[0] if len(hits) == 1 else old
            return _code_range(code, at, at + n)
        if hits:
            return None
    if len(spots) == 1:
        return _code_range(code, spots[0], spots[0] + n)
    return None


def reanchor_range(r: dict, code: Optional[str]) -> Optional[dict]:
    """A code range after the code changed, or None when it can't be placed safely.

    It goes to the copy of its text whose surroundings are unchanged: the copies
    with the same text on both sides, else those with the same text on one side.
    Among several such copies the one at its old index wins; with none there, it
    is dropped, not guessed. When no copy keeps any surroundings, it goes to the
    only copy in the whole code, if there is just one. The old index alone is
    never enough: a short piece like ``i`` sits at many indexes by chance."""
    return _reanchor_range(r, _Text(code))


def reanchor_links(links: Optional[Iterable], notes: Optional[str], code: Optional[str]) -> List[dict]:
    """Stored links after the explanation or the code changed.

    A span whose words are still at its indexes stays. Otherwise it moves to the
    copy of its words nearest its old start that overlaps no other span; with no
    such copy it is dropped. Lines past the end of the code are dropped, code
    ranges follow ``reanchor_range``, and a link left with no code is dropped."""
    text, src = _Text(notes), _Text(code)
    n_lines = line_count(code)
    candidates = []
    for raw in links or []:
        link = _as_dict(raw)
        lines = sorted({n for n in link.get("lines") or [] if 1 <= n <= n_lines})
        placed = [_reanchor_range(_as_dict(r), src) for r in link.get("ranges") or []]
        ranges: List[dict] = []
        for r in sorted((r for r in placed if r), key=lambda r: (r["start"], r["end"])):
            if not ranges or r["start"] >= ranges[-1]["end"]:
                ranges.append(r)
        quote = link.get("quote") or ""
        if (lines or ranges) and quote:
            candidates.append({"start": link["start"], "end": link["end"], "quote": quote, "lines": lines, "ranges": ranges})
    kept: List[dict] = []

    def free(start: int, end: int) -> bool:
        return all(end <= k["start"] or start >= k["end"] for k in kept)

    # Links still in place claim their spans first, so a moved one cannot take them.
    moved = []
    for link in candidates:
        s, e = link["start"], link["end"]
        if text.slice(s, e) == link["quote"] and free(s, e):
            kept.append(link)
        else:
            moved.append(link)
    for link in moved:
        n = _units(link["quote"])
        spots = [i for i in text.occurrences(link["quote"]) if free(i, i + n)]
        if spots:
            s = min(spots, key=lambda i: abs(i - link["start"]))
            kept.append({**link, "start": s, "end": s + n})
    kept.sort(key=lambda l: l["start"])
    return kept
