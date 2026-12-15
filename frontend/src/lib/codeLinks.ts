/**
 * Walkthrough links: one span of the optimized explanation (`notes[start:end]`,
 * the raw markdown) explains whole code lines (1-based, not necessarily next to
 * each other) and/or exact pieces of the code (`ranges`: `code[start:end]`, any
 * run of characters, as freely as selecting text). A link needs one or the other.
 * Explanation spans never overlap; a line or a piece can sit in any number of links.
 *
 * The backend (app/services/code_links.py) has the same rules and is the
 * authority; this copy lets the page show the result while you edit, and moves
 * a draft's links onto the text that is finally sent. Indexes are JavaScript
 * string indexes (UTF-16 units) on both sides.
 */

/** `code[start:end]` is `quote`; `before` / `after` are the code around it (CONTEXT characters at most). */
export type CodeRange = { start: number; end: number; quote: string; before?: string; after?: string };

/** `ranges` is missing on links saved before code pieces existed (decision 93). */
export type CodeLink = { start: number; end: number; quote: string; lines: number[]; ranges?: CodeRange[] };

export const CONTEXT = 16;

export function codeLines(code: string | null | undefined): string[] {
  return code ? code.split("\n") : [];
}

function occurrences(text: string, quote: string): number[] {
  const found: number[] = [];
  for (let i = text.indexOf(quote); i !== -1; i = text.indexOf(quote, i + 1)) found.push(i);
  return found;
}

const overlaps = (a: { start: number; end: number }, b: { start: number; end: number }) =>
  a.start < b.end && b.start < a.end;

const byStart = (a: { start: number; end: number }, b: { start: number; end: number }) => a.start - b.start || a.end - b.end;

/** A code piece with its text and surroundings, as stored. */
export function codeRange(code: string, start: number, end: number): CodeRange {
  return {
    start,
    end,
    quote: code.slice(start, end),
    before: code.slice(Math.max(0, start - CONTEXT), start),
    after: code.slice(end, end + CONTEXT),
  };
}

/**
 * A code piece after the code changed, or null when it can't be placed safely.
 * It goes to the copy of its text whose surroundings are unchanged (both sides,
 * else one side); among several, the one at its old index, else none. When no
 * copy keeps any surroundings, it goes to the only copy, if there is one.
 * Same algorithm as the backend's.
 */
export function reanchorRange(r: CodeRange, code: string): CodeRange | null {
  const { quote } = r;
  if (!quote) return null;
  const before = r.before ?? "";
  const after = r.after ?? "";
  const spots = occurrences(code, quote);
  const hasBefore = (i: number) => i >= before.length && code.slice(i - before.length, i) === before;
  const hasAfter = (i: number) => {
    const j = i + quote.length;
    return j + after.length <= code.length && code.slice(j, j + after.length) === after;
  };
  for (const test of [(i: number) => hasBefore(i) && hasAfter(i), (i: number) => hasBefore(i) || hasAfter(i)]) {
    const hits = spots.filter(test);
    if (hits.length === 1 || hits.includes(r.start)) {
      const at = hits.length === 1 ? hits[0] : r.start;
      return codeRange(code, at, at + quote.length);
    }
    if (hits.length) return null;
  }
  return spots.length === 1 ? codeRange(code, spots[0], spots[0] + quote.length) : null;
}

/** Pieces sorted, with any that overlap an earlier one left out. */
function disjoint(ranges: CodeRange[]): CodeRange[] {
  const out: CodeRange[] = [];
  for (const r of [...ranges].sort(byStart)) if (!out.length || r.start >= out[out.length - 1].end) out.push(r);
  return out;
}

/**
 * Links after the explanation or the code changed. A span whose words are still
 * at its indexes stays; otherwise it moves to the free copy of its words nearest
 * its old start, or is dropped. Lines past the end of the code are dropped, code
 * pieces follow `reanchorRange`, and a link left with no code is dropped.
 * Same algorithm as the backend's.
 */
export function reanchorLinks(links: CodeLink[] | null | undefined, notes: string, code: string): CodeLink[] {
  const lineCount = codeLines(code).length;
  const candidates: CodeLink[] = (links ?? [])
    .map((l) => ({
      start: l.start,
      end: l.end,
      quote: l.quote,
      lines: Array.from(new Set(l.lines.filter((n) => n >= 1 && n <= lineCount))).sort((a, b) => a - b),
      ranges: disjoint((l.ranges ?? []).map((r) => reanchorRange(r, code)).filter((r): r is CodeRange => r !== null)),
    }))
    .filter((l) => (l.lines.length > 0 || l.ranges.length > 0) && l.quote);
  const kept: CodeLink[] = [];
  const free = (start: number, end: number) => kept.every((k) => !overlaps(k, { start, end }));
  const moved: CodeLink[] = [];
  for (const l of candidates) {
    if (notes.slice(l.start, l.end) === l.quote && free(l.start, l.end)) kept.push(l);
    else moved.push(l);
  }
  for (const l of moved) {
    const spots = occurrences(notes, l.quote).filter((i) => free(i, i + l.quote.length));
    if (!spots.length) continue;
    const start = spots.reduce((best, i) => (Math.abs(i - l.start) < Math.abs(best - l.start) ? i : best));
    kept.push({ ...l, start, end: start + l.quote.length });
  }
  return kept.sort((a, b) => a.start - b.start);
}

/** A selected span with the whitespace at its edges left out, or null when nothing but whitespace is selected. */
export function trimSpan(text: string, start: number, end: number): { start: number; end: number } | null {
  let s = Math.max(0, Math.min(start, end));
  let e = Math.min(text.length, Math.max(start, end));
  while (s < e && /\s/.test(text[s])) s++;
  while (e > s && /\s/.test(text[e - 1])) e--;
  return s < e ? { start: s, end: e } : null;
}

/** The index of the link a span overlaps, or -1. `except` skips one link (the one being edited). */
export function overlappingLink(links: CodeLink[], span: { start: number; end: number }, except = -1): number {
  return links.findIndex((l, i) => i !== except && overlaps(l, span));
}

/**
 * A piece added to a link's pieces: one that touches or overlaps existing ones
 * merges with them; selecting exactly an existing piece again removes it.
 */
export function togglePiece(ranges: CodeRange[], code: string, span: { start: number; end: number }): CodeRange[] {
  if (ranges.some((r) => r.start === span.start && r.end === span.end)) {
    return ranges.filter((r) => !(r.start === span.start && r.end === span.end));
  }
  let { start, end } = span;
  const rest: CodeRange[] = [];
  for (const r of ranges) {
    if (r.start <= end && start <= r.end) {
      start = Math.min(start, r.start);
      end = Math.max(end, r.end);
    } else rest.push(r);
  }
  return [...rest, codeRange(code, start, end)].sort(byStart);
}

export type TextSegment = { start: number; end: number; link: number | null };

/** The explanation cut into plain runs and linked spans, in order, covering every character. */
export function segmentText(notes: string, links: { start: number; end: number }[]): TextSegment[] {
  const segments: TextSegment[] = [];
  let at = 0;
  links
    .map((l, i) => ({ l, i }))
    .sort((a, b) => a.l.start - b.l.start)
    .forEach(({ l, i }) => {
      if (l.start > at) segments.push({ start: at, end: l.start, link: null });
      segments.push({ start: l.start, end: l.end, link: i });
      at = l.end;
    });
  if (at < notes.length) segments.push({ start: at, end: notes.length, link: null });
  return segments;
}

/** Offset of each line's first character in the code (line n is `starts[n - 1]`). */
export function lineStarts(code: string): number[] {
  const starts = [0];
  for (let i = code.indexOf("\n"); i !== -1; i = code.indexOf("\n", i + 1)) starts.push(i + 1);
  return starts;
}

/** The 1-based lines a code piece touches. */
export function rangeLines(starts: number[], r: { start: number; end: number }): number[] {
  const out: number[] = [];
  for (let i = 0; i < starts.length; i++) {
    const lineEnd = i + 1 < starts.length ? starts[i + 1] - 1 : Infinity;
    if (starts[i] < r.end && r.start <= lineEnd) out.push(i + 1);
    if (starts[i] >= r.end) break;
  }
  return out;
}

/** "Line 4", "Lines 2, 5–7": a link's lines for a label. */
export function describeLines(lines: number[]): string {
  const sorted = [...lines].sort((a, b) => a - b);
  const parts: string[] = [];
  for (let i = 0; i < sorted.length; i++) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j++;
    parts.push(i === j ? `${sorted[i]}` : `${sorted[i]}–${sorted[j]}`);
    i = j;
  }
  return `${sorted.length === 1 ? "Line" : "Lines"} ${parts.join(", ")}`;
}

/** What a link points at, for a label: "Line 4 · `dp[i]`", "`seen`, `i`". */
export function describeTarget(link: { lines: number[]; ranges?: CodeRange[] }): string {
  const parts: string[] = [];
  if (link.lines.length) parts.push(describeLines(link.lines));
  const pieces = (link.ranges ?? []).map((r) => {
    const flat = r.quote.replace(/\s+/g, " ").trim();
    return `“${flat.length > 24 ? `${flat.slice(0, 23)}…` : flat}”`;
  });
  if (pieces.length) parts.push(pieces.join(", "));
  return parts.join(" · ") || "No code yet";
}

export const sameLinks = (a: CodeLink[], b: CodeLink[]) => JSON.stringify(a) === JSON.stringify(b);

// ---- Drawing pieces inside highlighted code ----

/** A run of one line's characters (offsets within the line) to mark or to hide. */
export type LinePiece = { start: number; end: number; className?: string; links?: number[]; hidden?: boolean };

const ENTITY = /&(?:[a-z]+|#\d+|#x[0-9a-f]+);/gi;

const escapeAttr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/**
 * One line of highlight.js HTML with pieces drawn into it: marked runs are
 * wrapped in `<mark>` (inside the token spans, so colours are kept), hidden
 * runs are left out and stand as one `hiddenHtml` placeholder each. Character
 * offsets count the text (an entity like `&lt;` is one character), so they
 * match the code string.
 */
export function decorateLine(html: string, pieces: LinePiece[]): string {
  if (!pieces.length) return html;
  type State = { key: string; hidden: LinePiece | null; classes: string; links: number[] };
  const stateAt = (pos: number): State => {
    const covering = pieces.filter((p) => p.start <= pos && pos < p.end);
    const hidden = covering.find((p) => p.hidden) ?? null;
    const classes = Array.from(new Set(covering.flatMap((p) => (p.className ? p.className.split(" ") : [])))).join(" ");
    const links = Array.from(new Set(covering.flatMap((p) => p.links ?? []))).sort((x, y) => x - y);
    return { key: hidden ? `h${hidden.start}` : `${classes}|${links.join(" ")}`, hidden, classes, links };
  };
  const wrap = (state: State, text: string) => {
    if (!text) return "";
    if (!state.classes && !state.links.length) return text;
    const attrs = state.links.length ? ` data-links="${state.links.join(" ")}"` : "";
    return `<mark class="walkthrough__piece ${escapeAttr(state.classes)}"${attrs}>${text}</mark>`;
  };
  const charPattern = new RegExp(`${ENTITY.source}|[\\s\\S]`, "gi");
  let out = "";
  let pos = 0;
  let lastHidden: string | null = null; // the hidden run whose placeholder is already out
  for (const part of html.split(/(<[^>]+>)/)) {
    if (!part) continue;
    if (part.startsWith("<")) {
      out += part;
      continue;
    }
    let state: State | null = null;
    let buf = "";
    for (const ch of part.match(charPattern) ?? []) {
      const next = stateAt(pos++);
      if (next.hidden) {
        if (state && !state.hidden) out += wrap(state, buf);
        buf = "";
        if (lastHidden !== next.key) out += hiddenHtml(next.hidden.end - next.hidden.start);
        lastHidden = next.key;
        state = next;
        continue;
      }
      lastHidden = null;
      if (state && state.key !== next.key) {
        if (!state.hidden) out += wrap(state, buf);
        buf = "";
      }
      state = next;
      buf += ch;
    }
    if (state && !state.hidden) out += wrap(state, buf);
  }
  return out;
}

/** What stands for `length` hidden characters of code; `data-len` lets selections still map onto the code. */
export const hiddenHtml = (length: number) => `<span class="walkthrough__hidden" data-len="${length}" title="Hidden code">⋯</span>`;

// ---- Showing only part of the code ----

/** Show all code; hide the chosen code; or hide everything but the chosen code. Display only. */
export type CodeVisibility = "all" | "hide" | "only";

/** The code a set of links points at: whole lines and pieces. */
export type CodeFocus = { lines: Set<number>; ranges: { start: number; end: number }[] };

export function focusOf(links: CodeLink[]): CodeFocus {
  return {
    lines: new Set(links.flatMap((l) => l.lines)),
    ranges: links.flatMap((l) => (l.ranges ?? []).map(({ start, end }) => ({ start, end }))),
  };
}

/** One row of the code view: a line (with its hidden runs) or a fold standing for lines left out. */
export type CodeRow =
  | { kind: "line"; line: number; hidden: { start: number; end: number }[] }
  | { kind: "fold"; from: number; to: number };

/** Within-line runs of `ranges` on line `n` (0-based offsets in the line). */
function runsOnLine(starts: number[], code: string, n: number, ranges: { start: number; end: number }[]) {
  const lineStart = starts[n - 1];
  const lineEnd = n < starts.length ? starts[n] - 1 : code.length;
  return ranges
    .filter((r) => r.start < lineEnd && r.end > lineStart)
    .map((r) => ({ start: Math.max(r.start, lineStart) - lineStart, end: Math.min(r.end, lineEnd) - lineStart }))
    .filter((r) => r.end > r.start);
}

/** The complement of sorted-or-not runs within [0, length). */
function complement(runs: { start: number; end: number }[], length: number) {
  const out: { start: number; end: number }[] = [];
  let at = 0;
  for (const r of [...runs].sort(byStart)) {
    if (r.start > at) out.push({ start: at, end: r.start });
    at = Math.max(at, r.end);
  }
  if (at < length) out.push({ start: at, end: length });
  return out;
}

/**
 * The rows to draw for a visibility mode. Line numbers always stay those of the
 * code. "hide": the chosen pieces become placeholders and chosen whole lines
 * show only their number and a placeholder. "only": every character outside the
 * chosen code is left out; lines with nothing chosen fold into one row per run.
 */
export function codeRows(code: string, mode: CodeVisibility, focus: CodeFocus): CodeRow[] {
  const lines = codeLines(code);
  const starts = lineStarts(code);
  const rows: CodeRow[] = [];
  for (let n = 1; n <= lines.length; n++) {
    const length = lines[n - 1].length;
    if (mode === "all") {
      rows.push({ kind: "line", line: n, hidden: [] });
      continue;
    }
    const whole = focus.lines.has(n);
    const chosen = runsOnLine(starts, code, n, focus.ranges);
    if (mode === "hide") {
      // Pieces of two links can overlap: merged, so each hidden run counts its characters once.
      rows.push({ kind: "line", line: n, hidden: whole ? (length ? [{ start: 0, end: length }] : []) : complement(complement(chosen, length), length) });
      continue;
    }
    if (whole) rows.push({ kind: "line", line: n, hidden: [] });
    else if (chosen.length) rows.push({ kind: "line", line: n, hidden: complement(chosen, length) });
    else {
      const last = rows[rows.length - 1];
      if (last?.kind === "fold") last.to = n;
      else rows.push({ kind: "fold", from: n, to: n });
    }
  }
  return rows;
}
