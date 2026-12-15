/**
 * Walkthrough links: one span of the optimized explanation (`notes[start:end]`,
 * the raw markdown) explains a set of code lines (1-based, not necessarily next
 * to each other). Spans never overlap; a line can sit in any number of links.
 *
 * The backend (app/services/code_links.py) has the same rules and is the
 * authority; this copy lets the page show the result while you edit, and moves
 * a draft's links onto the text that is finally sent.
 */

export type CodeLink = { start: number; end: number; quote: string; lines: number[] };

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

/**
 * Links after the explanation or the code changed. A span whose words are still
 * at its indexes stays; otherwise it moves to the free copy of its words nearest
 * its old start, or is dropped. Lines past the end of the code are dropped, and
 * a link left with no line is dropped. Same algorithm as the backend's.
 */
export function reanchorLinks(links: CodeLink[] | null | undefined, notes: string, code: string): CodeLink[] {
  const lineCount = codeLines(code).length;
  const candidates = (links ?? [])
    .map((l) => ({ ...l, lines: Array.from(new Set(l.lines.filter((n) => n >= 1 && n <= lineCount))).sort((a, b) => a - b) }))
    .filter((l) => l.lines.length > 0 && l.quote);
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
export function trimSpan(notes: string, start: number, end: number): { start: number; end: number } | null {
  let s = Math.max(0, Math.min(start, end));
  let e = Math.min(notes.length, Math.max(start, end));
  while (s < e && /\s/.test(notes[s])) s++;
  while (e > s && /\s/.test(notes[e - 1])) e--;
  return s < e ? { start: s, end: e } : null;
}

/** The index of the link a span overlaps, or -1. `except` skips one link (the one being edited). */
export function overlappingLink(links: CodeLink[], span: { start: number; end: number }, except = -1): number {
  return links.findIndex((l, i) => i !== except && overlaps(l, span));
}

export type TextSegment = { start: number; end: number; link: number | null };

/** The explanation cut into plain runs and linked spans, in order, covering every character. */
export function segmentText(notes: string, links: CodeLink[]): TextSegment[] {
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

export const sameLinks = (a: CodeLink[], b: CodeLink[]) => JSON.stringify(a) === JSON.stringify(b);
