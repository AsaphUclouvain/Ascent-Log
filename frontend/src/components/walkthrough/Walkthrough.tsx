"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { ChevronLeft, ChevronRight, Eye, EyeOff, Link2, ScanEye, Trash2, X } from "lucide-react";
import { highlightLines, languageLabel } from "@/lib/highlight";
import {
  type CodeLink,
  type CodeRange,
  type CodeVisibility,
  type LinePiece,
  codeRows,
  decorateLine,
  describeTarget,
  focusOf,
  lineStarts,
  overlappingLink,
  rangeLines,
  segmentText,
  togglePiece,
  trimSpan,
} from "@/lib/codeLinks";
import { SECTION_SCROLL } from "@/components/ui/scrollArea";

export type WalkthroughMode = "review" | "link";

interface WalkthroughProps {
  /** The optimized explanation, as the raw markdown that link indexes count in. */
  notes: string;
  code: string;
  language?: string | null;
  links: CodeLink[];
  onChange: (links: CodeLink[]) => void;
  initialMode?: WalkthroughMode;
}

/** What Review mode lights up: one link (from its span, a code piece or Next/Previous) or one line (and every span that explains it). */
type Focus = { kind: "link"; index: number } | { kind: "line"; line: number } | null;

type Span = { start: number; end: number };

/** Character offset of a DOM point inside `root`, counting only its text (= the explanation). */
function textOffset(root: HTMLElement, node: Node, offset: number): number {
  const range = document.createRange();
  range.selectNodeContents(root);
  range.setEnd(node, offset);
  return range.toString().length;
}

/**
 * Offset in the code of a DOM point inside the code pane. Each line's source
 * sits in a `.walkthrough__src` with `data-start` (its first character in the
 * code); line numbers are outside it and don't count. A hidden run counts as
 * its `data-len` characters, so selecting around it still maps to the code.
 */
function codeOffset(pane: HTMLElement, node: Node, offset: number): number | null {
  const el = node instanceof Element ? node : node.parentElement;
  const row = el?.closest<HTMLElement>("[data-line]");
  const src = row?.querySelector<HTMLElement>(".walkthrough__src");
  if (!row || !src || !pane.contains(row)) {
    // The point sits between rows: take the start of the next row with source.
    if (!(node instanceof Element) || !pane.contains(node)) return null;
    const next = Array.from(node.childNodes).slice(offset).map((c) => (c instanceof Element ? c.querySelector<HTMLElement>(".walkthrough__src") : null)).find(Boolean);
    return next ? Number(next.dataset.start) : null;
  }
  const start = Number(src.dataset.start);
  const range = document.createRange();
  range.selectNodeContents(src);
  if (!src.contains(node)) return range.comparePoint(node, offset) < 0 ? start : start + Number(src.dataset.len);
  range.setEnd(node, offset);
  let n = range.toString().length;
  src.querySelectorAll<HTMLElement>(".walkthrough__hidden").forEach((h) => {
    if (range.isPointInRange(h, 0) && range.comparePoint(h, h.childNodes.length) <= 0 && !(node === h || h.contains(node))) {
      n += Number(h.dataset.len) - (h.textContent?.length ?? 0);
    }
  });
  return start + n;
}

/**
 * One line's source. Memoized so that a render that leaves its HTML alone never
 * touches its DOM: rewriting it would drop the selection being made in the code.
 */
const CodeSource = memo(function CodeSource({ start, length, html }: { start: number; length: number; html: string }) {
  return <code className="walkthrough__src" data-start={start} data-len={length} dangerouslySetInnerHTML={{ __html: html }} />;
});

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * Brings `el` into view, scrolling its pane first and the page only when the
 * pane alone can't show it (phones, where the panes are stacked). `scroll-margin`
 * in the CSS keeps it clear of the edges and of the sticky line numbers.
 */
function reveal(el: Element | null | undefined) {
  el?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: reducedMotion() ? "auto" : "smooth" });
}

const explainedBy = (line: number, parts: number) =>
  `Line ${line} · explained by ${parts === 1 ? "1 part" : `${parts} parts`} of the explanation`;

const toggle = (lines: number[], n: number) =>
  lines.includes(n) ? lines.filter((x) => x !== n) : [...lines, n].sort((a, b) => a - b);

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));

const VISIBILITY: { value: CodeVisibility; label: string; title: string; Icon: typeof Eye }[] = [
  { value: "all", label: "All", title: "Show all the code", Icon: Eye },
  { value: "hide", label: "Hide", title: "Hide the selected code", Icon: EyeOff },
  { value: "only", label: "Only", title: "Show only the selected code", Icon: ScanEye },
];

/**
 * The optimized explanation and its code side by side, with links between them.
 * Review: tap a linked part of the explanation (or step with Previous / Next) to
 * light its code, or tap marked code to light the parts that explain it.
 * Link: select words, then select any code (like selecting text) or tap whole
 * lines, and Add link. Next to the code, All / Hide / Only show or hide the
 * selected code for recall; that only changes the view, never the code.
 */
export default function Walkthrough({ notes, code, language, links, onChange, initialMode = "review" }: WalkthroughProps) {
  const [mode, setMode] = useState<WalkthroughMode>(initialMode);
  const [focus, setFocus] = useState<Focus>(null);
  const [visibility, setVisibility] = useState<CodeVisibility>("all");
  // Link mode: the span being linked (new) or the link being edited, and the code it points at.
  const [pendingSpan, setPendingSpan] = useState<Span | null>(null);
  const [pendingLines, setPendingLines] = useState<number[]>([]);
  const [pendingRanges, setPendingRanges] = useState<CodeRange[]>([]);
  /** The last code selected (by drag, keyboard or touch handles), until it is added. Not drawn: redrawing the
   *  code would drop the browser's own selection, which already shows it. */
  const [codeSelection, setCodeSelection] = useState<Span | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const editingRef = useRef(editing);
  editingRef.current = editing;

  const rootRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const codeScrollRef = useRef<HTMLDivElement>(null);
  const spanRefs = useRef<Map<number, HTMLElement>>(new Map());

  const { lines: lineHtml, language: shownLanguage } = useMemo(() => highlightLines(code, language), [code, language]);
  const starts = useMemo(() => lineStarts(code), [code]);
  const segments = useMemo(() => {
    if (!pendingSpan) return segmentText(notes, links);
    // The span being linked shows as its own segment (-1) until it becomes a link.
    return segmentText(notes, [...links, pendingSpan]).map((s) => (s.link === links.length ? { ...s, link: -1 } : s));
  }, [notes, links, pendingSpan]);

  // Every line a link touches, by its whole lines or its pieces: these lines are marked and tappable.
  const linksOfLine = useMemo(() => {
    const map = new Map<number, number[]>();
    links.forEach((l, i) => {
      const touched = new Set([...l.lines, ...(l.ranges ?? []).flatMap((r) => rangeLines(starts, r))]);
      touched.forEach((n) => map.set(n, [...(map.get(n) ?? []), i]));
    });
    return map;
  }, [links, starts]);

  const drafting = pendingSpan !== null || editing !== null;

  /** The code the visibility buttons act on: the draft's, the lit link's, else every linked piece of code. */
  const selected = useMemo(() => {
    if (mode === "link" && drafting) return focusOf([{ start: 0, end: 0, quote: "", lines: pendingLines, ranges: pendingRanges }]);
    if (mode === "review" && focus?.kind === "link" && links[focus.index]) return focusOf([links[focus.index]]);
    if (mode === "review" && focus?.kind === "line") return focusOf((linksOfLine.get(focus.line) ?? []).map((i) => links[i]));
    return focusOf(links);
  }, [mode, drafting, pendingLines, pendingRanges, focus, links, linksOfLine]);
  const hasSelected = selected.lines.size > 0 || selected.ranges.length > 0;
  const shownVisibility: CodeVisibility = hasSelected ? visibility : "all";
  const rows = useMemo(() => codeRows(code, shownVisibility, selected), [code, shownVisibility, selected]);

  const resetDraft = useCallback(() => {
    setPendingSpan(null);
    setPendingLines([]);
    setPendingRanges([]);
    setCodeSelection(null);
    setEditing(null);
    window.getSelection()?.removeAllRanges();
  }, []);

  const switchMode = (next: WalkthroughMode) => {
    setMode(next);
    setFocus(null);
    setNotice(null);
    resetDraft();
  };

  const addPiece = useCallback(
    (span: Span) => {
      setPendingRanges((ranges) => togglePiece(ranges, code, span));
      setCodeSelection(null);
      window.getSelection()?.removeAllRanges();
    },
    [code]
  );

  // Link mode: a selection in the explanation becomes the span to link; one in the code, a piece to add.
  useEffect(() => {
    if (mode !== "link") return;
    const onSelection = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || sel.rangeCount === 0) return;
      const range = sel.getRangeAt(0);
      const text = textRef.current;
      const pane = codeScrollRef.current;
      if (pane && pane.contains(range.startContainer) && pane.contains(range.endContainer)) {
        const a = codeOffset(pane, range.startContainer, range.startOffset);
        const b = codeOffset(pane, range.endContainer, range.endOffset);
        setCodeSelection(a === null || b === null ? null : trimSpan(code, a, b));
        return;
      }
      if (!text || !text.contains(range.startContainer) || !text.contains(range.endContainer)) return;
      const span = trimSpan(notes, textOffset(text, range.startContainer, range.startOffset), textOffset(text, range.endContainer, range.endOffset));
      if (!span) return;
      if (overlappingLink(links, span) !== -1) {
        setNotice("That overlaps a part that is already linked. Tap the linked part to change its code.");
        return;
      }
      setNotice(null);
      if (editingRef.current !== null) {
        // Leaving a link's edit for a new span: its code is not the new span's.
        setEditing(null);
        setPendingLines([]);
        setPendingRanges([]);
      }
      setPendingSpan(span);
    };
    document.addEventListener("selectionchange", onSelection);
    return () => document.removeEventListener("selectionchange", onSelection);
  }, [mode, notes, code, links]);

  // A mouse drag over the code adds its selection at once; touch and keyboard use the bar's button.
  const onCodeMouseUp = () => {
    if (mode !== "link") return;
    window.setTimeout(() => {
      const pane = codeScrollRef.current;
      const sel = window.getSelection();
      if (!pane || !sel || sel.isCollapsed || sel.rangeCount === 0) return;
      const range = sel.getRangeAt(0);
      if (!pane.contains(range.startContainer) || !pane.contains(range.endContainer)) return;
      const a = codeOffset(pane, range.startContainer, range.startOffset);
      const b = codeOffset(pane, range.endContainer, range.endOffset);
      const span = a === null || b === null ? null : trimSpan(code, a, b);
      if (!span) return;
      if (!pendingSpan && editingRef.current === null) {
        setNotice("First select some words in the explanation.");
        return;
      }
      addPiece(span);
    }, 0);
  };

  // Review mode: bring what lit up into view in the other pane (or both, for Next / Previous).
  const pendingReveal = useRef<{ index: number; both: boolean } | null>(null);
  useEffect(() => {
    const pane = codeScrollRef.current;
    if (focus?.kind === "line") {
      const index = linksOfLine.get(focus.line)?.[0];
      if (index !== undefined) reveal(spanRefs.current.get(index));
    } else if (focus?.kind === "link" && pendingReveal.current) {
      const { index, both } = pendingReveal.current;
      const line = links[index]?.lines[0];
      reveal(pane?.querySelector(`mark[data-links~="${index}"]`) ?? (line ? pane?.querySelector(`[data-line="${line}"]`) : null));
      // Phones: the explanation is above the code; keep the code in view, the part is shown in the bar's hint.
      if (both && window.matchMedia("(min-width: 1024px)").matches) reveal(spanRefs.current.get(index));
    }
    pendingReveal.current = null;
  }, [focus, linksOfLine, links, rows]);

  const focusLink = (index: number, both = false) => {
    pendingReveal.current = { index, both };
    setFocus({ kind: "link", index });
  };

  const activeIndex = focus?.kind === "link" ? focus.index : null;
  const step = (dir: 1 | -1) => {
    if (!links.length) return;
    const next = activeIndex === null ? (dir === 1 ? 0 : links.length - 1) : activeIndex + dir;
    if (next < 0 || next >= links.length) return;
    focusLink(next, true);
  };
  const stepRef = useRef(step);
  stepRef.current = step;

  // Review mode keys, only while focus is in the walkthrough and not in a field: ← / → step, Esc clears.
  useEffect(() => {
    if (mode !== "review") return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      const root = rootRef.current;
      if (!root || !root.contains(document.activeElement) || isTyping(e.target)) return;
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        stepRef.current(e.key === "ArrowRight" ? 1 : -1);
      } else if (e.key === "Escape") setFocus(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [mode]);

  const lineIsLit = (n: number) => {
    if (mode === "link") return drafting ? pendingLines.includes(n) : false;
    if (focus?.kind === "link") return links[focus.index]?.lines.includes(n) ?? false;
    return focus?.kind === "line" && focus.line === n;
  };
  const spanIsLit = (index: number) => {
    if (mode === "link") return index === -1 || index === editing;
    if (focus?.kind === "link") return focus.index === index;
    return focus?.kind === "line" && (linksOfLine.get(focus.line)?.includes(index) ?? false);
  };

  /** The pieces drawn on line n: linked, lit, picked, and hidden runs. */
  const piecesOf = (n: number, hidden: Span[]): LinePiece[] => {
    const lineStart = starts[n - 1];
    const lineEnd = n < starts.length ? starts[n] - 1 : code.length;
    const onLine = (r: Span) => r.start < lineEnd && r.end > lineStart;
    const local = (r: Span) => ({ start: Math.max(r.start, lineStart) - lineStart, end: Math.min(r.end, lineEnd) - lineStart });
    const pieces: LinePiece[] = [];
    if (mode === "link") {
      if (drafting) pendingRanges.filter(onLine).forEach((r) => pieces.push({ ...local(r), className: "walkthrough__piece--picked" }));
    } else {
      links.forEach((l, i) =>
        (l.ranges ?? []).filter(onLine).forEach((r) => {
          const lit = focus?.kind === "link" ? focus.index === i : focus?.kind === "line" && focus.line === n;
          pieces.push({ ...local(r), links: [i], className: lit ? "walkthrough__piece--lit" : "walkthrough__piece--linked" });
        })
      );
    }
    hidden.forEach((h) => pieces.push({ ...h, hidden: true }));
    return pieces.filter((p) => p.end > p.start);
  };

  const onSpan = (index: number) => {
    if (mode === "review") {
      if (focus?.kind === "link" && focus.index === index) setFocus(null);
      else focusLink(index);
      return;
    }
    // A tap (not the end of a drag) on a linked part opens it for editing.
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed) return;
    setPendingSpan(null);
    setNotice(null);
    setCodeSelection(null);
    setEditing(index);
    setPendingLines(links[index].lines);
    setPendingRanges(links[index].ranges ?? []);
  };

  const onLine = (n: number, e?: MouseEvent) => {
    if (mode === "review") {
      // A tap on a linked piece lights that piece's link; elsewhere on a marked line, the line.
      const mark = (e?.target as Element | null)?.closest?.("mark[data-links]");
      if (mark) {
        const index = Number(mark.getAttribute("data-links")!.split(" ")[0]);
        if (focus?.kind === "link" && focus.index === index) setFocus(null);
        else focusLink(index);
        return;
      }
      if (!linksOfLine.has(n)) return;
      setFocus((f) => (f?.kind === "line" && f.line === n ? null : { kind: "line", line: n }));
      return;
    }
    // Link mode: the code itself is for selecting, like text; a whole line is its number (or Enter on it).
    if (e && !(e.target as Element | null)?.closest?.(".walkthrough__gutter")) return;
    if (!drafting) {
      setNotice("First select some words in the explanation.");
      return;
    }
    setNotice(null);
    setPendingLines((lines) => toggle(lines, n));
  };

  const hasTarget = pendingLines.length > 0 || pendingRanges.length > 0;
  const addLink = () => {
    if (!pendingSpan || !hasTarget) return;
    const link = { ...pendingSpan, quote: notes.slice(pendingSpan.start, pendingSpan.end), lines: pendingLines, ranges: pendingRanges };
    onChange([...links, link].sort((a, b) => a.start - b.start));
    resetDraft();
  };
  const saveEdit = () => {
    if (editing === null) return;
    if (!hasTarget) return removeLink(editing);
    onChange(links.map((l, i) => (i === editing ? { ...l, lines: pendingLines, ranges: pendingRanges } : l)));
    resetDraft();
  };
  const removeLink = (index: number) => {
    onChange(links.filter((_, i) => i !== index));
    resetDraft();
    setFocus(null);
  };

  const activate = (fn: () => void) => (e: KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      fn();
    }
  };

  spanRefs.current.clear();
  const linkMode = mode === "link";
  const draftQuote = editing !== null ? links[editing]?.quote : pendingSpan ? notes.slice(pendingSpan.start, pendingSpan.end) : "";
  const selectionQuote = codeSelection ? code.slice(codeSelection.start, codeSelection.end).replace(/\s+/g, " ") : "";
  const active = activeIndex !== null ? links[activeIndex] : undefined;

  const reviewHint =
    links.length === 0
      ? "Nothing is linked yet. Switch to Link to connect parts of your explanation to the code."
      : focus?.kind === "line"
        ? explainedBy(focus.line, linksOfLine.get(focus.line)?.length ?? 0)
        : "Tap an underlined part of the explanation or marked code to see what goes with it, or step through below.";

  return (
    <div ref={rootRef} className="walkthrough flex min-h-0 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div role="tablist" aria-label="Walkthrough mode" className="inline-flex rounded-md border border-line-strong bg-surface p-0.5">
          {(["review", "link"] as const).map((m) => (
            <button
              key={m}
              role="tab"
              aria-selected={mode === m}
              onClick={() => switchMode(m)}
              className={`rounded px-3 py-1 text-[13px] font-medium ${mode === m ? "bg-ink text-on-ink" : "text-ink-muted hover:text-ink"}`}
            >
              {m === "review" ? "Review" : "Link"}
            </button>
          ))}
        </div>
        <p className="min-w-0 flex-1 text-[13px] text-ink-muted" aria-live="polite" data-testid="walkthrough-hint">
          {linkMode
            ? drafting
              ? editing !== null
                ? "Select code to add or remove a piece, or tap line numbers for whole lines."
                : "Now select the code these words explain, a variable or any part, or tap line numbers for whole lines."
              : "Select words in the explanation, then the code they explain. Tap a linked part to change it."
            : reviewHint}
        </p>
      </div>

      <div className="grid min-h-0 grid-cols-1 gap-3 lg:grid-cols-2">
        <section className="flex min-h-0 flex-col overflow-hidden rounded-lg border border-line bg-surface" aria-label="Optimized explanation">
          <div className="flex h-10 shrink-0 items-center border-b border-line bg-surface-2 px-4 text-[13px] font-semibold">
            <span>Optimized explanation</span>
          </div>
          <div className="walkthrough__pane overflow-auto p-4">
            <div
              ref={textRef}
              data-testid="walkthrough-text"
              className={`whitespace-pre-wrap break-words text-[14px] leading-7 text-ink ${linkMode ? "cursor-text" : ""}`}
            >
              {segments.map((s) => {
                const text = notes.slice(s.start, s.end);
                if (s.link === null) return <span key={s.start}>{text}</span>;
                const index = s.link;
                const lit = spanIsLit(index);
                const pending = index === -1;
                return (
                  <span
                    key={s.start}
                    ref={(el) => {
                      if (el && index >= 0) spanRefs.current.set(index, el);
                    }}
                    data-link={index}
                    role={pending ? undefined : "button"}
                    tabIndex={pending ? undefined : 0}
                    aria-pressed={pending ? undefined : lit}
                    aria-current={!linkMode && activeIndex === index ? "step" : undefined}
                    onClick={pending ? undefined : () => onSpan(index)}
                    onKeyDown={pending ? undefined : activate(() => onSpan(index))}
                    className={`walkthrough__span rounded-[3px] ${
                      pending
                        ? "walkthrough__span--pending"
                        : lit
                          ? linkMode
                            ? "walkthrough__span--editing"
                            : "walkthrough__span--lit"
                          : "walkthrough__span--linked"
                    }`}
                  >
                    {text}
                  </span>
                );
              })}
            </div>
          </div>
        </section>

        <section className="flex min-h-0 flex-col overflow-hidden rounded-lg border border-line bg-surface" aria-label="Optimized code">
          <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-line bg-surface-2 pl-4 pr-2 text-[13px] font-semibold">
            <span className="truncate">
              Code <span className="ml-1 text-[12px] font-normal text-ink-muted">{languageLabel(shownLanguage)}</span>
            </span>
            <div role="radiogroup" aria-label="Show code" className="inline-flex shrink-0 rounded-md border border-line-strong bg-surface p-0.5">
              {VISIBILITY.map(({ value, label, title, Icon }) => (
                <button
                  key={value}
                  role="radio"
                  aria-checked={shownVisibility === value}
                  disabled={value !== "all" && !hasSelected}
                  onClick={() => setVisibility(value)}
                  title={title}
                  data-testid={`walkthrough-show-${value}`}
                  className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[12px] font-medium disabled:cursor-not-allowed disabled:opacity-40 ${
                    shownVisibility === value ? "bg-ink text-on-ink" : "text-ink-muted hover:text-ink"
                  }`}
                >
                  <Icon size={13} aria-hidden /> {label}
                </button>
              ))}
            </div>
          </div>
          <div
            ref={codeScrollRef}
            onMouseUp={onCodeMouseUp}
            className="walkthrough__pane walkthrough__code overflow-auto py-2"
            data-testid="walkthrough-code"
            data-visibility={shownVisibility}
          >
            <div className="hljs min-w-full w-max">
              {rows.map((row) => {
                if (row.kind === "fold") {
                  return (
                    <button
                      key={`fold-${row.from}`}
                      onClick={() => setVisibility("all")}
                      className="walkthrough__fold"
                      data-testid="walkthrough-fold"
                      title="Show all the code"
                    >
                      <span className="walkthrough__gutter" aria-hidden>⋮</span>
                      <span>{row.from === row.to ? `Line ${row.from} hidden` : `Lines ${row.from}–${row.to} hidden`}</span>
                    </button>
                  );
                }
                const n = row.line;
                const lit = lineIsLit(n);
                const linked = linksOfLine.has(n);
                const clickable = linkMode || linked;
                const source = code.slice(starts[n - 1], n < starts.length ? starts[n] - 1 : code.length);
                const html = decorateLine(lineHtml[n - 1] ?? "", piecesOf(n, row.hidden));
                return (
                  <div
                    key={n}
                    data-line={n}
                    role={clickable ? "button" : undefined}
                    tabIndex={clickable ? 0 : undefined}
                    aria-pressed={clickable ? lit : undefined}
                    aria-label={clickable ? `Line ${n}` : undefined}
                    onClick={(e) => onLine(n, e)}
                    onKeyDown={clickable ? activate(() => onLine(n)) : undefined}
                    className={`walkthrough__line flex ${clickable ? "cursor-pointer" : ""} ${linkMode ? "walkthrough__line--selectable" : ""} ${
                      lit ? (linkMode ? "walkthrough__line--picked" : "walkthrough__line--lit") : ""
                    }`}
                  >
                    <span className="walkthrough__gutter" aria-hidden>
                      <span className={`walkthrough__dot ${linked ? "walkthrough__dot--on" : ""}`} />
                      {n}
                    </span>
                    <CodeSource start={starts[n - 1]} length={source.length} html={html || " "} />
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      {!linkMode && links.length > 0 && (
        <div
          className="walkthrough__bar sticky bottom-0 z-10 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-line-strong bg-surface p-3 shadow-[0_-4px_16px_rgb(0,0,0,0.08)]"
          role="group"
          aria-label="Step through the explanation"
          data-testid="walkthrough-steps"
        >
          <div className="min-w-0 flex-1 text-[13px]" aria-live="polite">
            {active ? (
              <>
                <span className="line-clamp-2 break-words font-medium text-ink" data-testid="walkthrough-step-quote">“{active.quote}”</span>
                <span className="text-ink-muted">{describeTarget(active)}</span>
              </>
            ) : (
              <span className="text-ink-muted">Step through each linked part of your explanation and its code.</span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              onClick={() => step(-1)}
              disabled={activeIndex === null || activeIndex === 0}
              aria-keyshortcuts="ArrowLeft"
              title="Previous linked part (←)"
              data-testid="walkthrough-prev"
              className="inline-flex items-center gap-1 rounded-md border border-line-strong bg-surface px-2.5 py-1.5 text-[13px] font-medium hover:bg-paper disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft size={15} aria-hidden /> Previous
            </button>
            <button
              onClick={() => step(1)}
              disabled={activeIndex === links.length - 1}
              aria-keyshortcuts="ArrowRight"
              title="Next linked part (→)"
              data-testid="walkthrough-next"
              className="inline-flex items-center gap-1 rounded-md bg-accent px-3 py-1.5 text-[13px] font-semibold text-white hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-40"
            >
              {activeIndex === null ? "Start" : "Next"} <ChevronRight size={15} aria-hidden />
            </button>
          </div>
        </div>
      )}

      {linkMode && (notice || drafting) && (
        <div className="walkthrough__bar sticky bottom-0 z-10 rounded-lg border border-line-strong bg-surface p-3 shadow-[0_-4px_16px_rgb(0,0,0,0.08)]" data-testid="walkthrough-bar">
          {notice && <p className="mb-2 text-[13px] text-warn" role="status">{notice}</p>}
          {drafting && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <div className="min-w-0 flex-1 text-[13px]">
                <span className="line-clamp-2 break-words font-medium text-ink">“{draftQuote}”</span>
                <span className="text-ink-muted" data-testid="walkthrough-draft-target">
                  {describeTarget({ lines: pendingLines, ranges: pendingRanges })}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {codeSelection && (
                  <button
                    // Keep the code selection when the button is pressed (touch, keyboard).
                    onPointerDown={(e) => e.preventDefault()}
                    onClick={() => addPiece(codeSelection)}
                    data-testid="walkthrough-add-piece"
                    className="max-w-[16rem] truncate rounded-md border border-accent bg-surface px-3 py-1.5 text-[13px] font-medium text-accent hover:bg-paper"
                  >
                    + “{selectionQuote.length > 20 ? `${selectionQuote.slice(0, 19)}…` : selectionQuote}”
                  </button>
                )}
                {editing !== null && (
                  <button onClick={() => removeLink(editing)} className="inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-surface px-3 py-1.5 text-[13px] font-medium text-danger hover:bg-paper">
                    <Trash2 size={14} aria-hidden /> Delete
                  </button>
                )}
                <button onClick={resetDraft} className="rounded-md border border-line-strong bg-surface px-3 py-1.5 text-[13px] font-medium hover:bg-paper">
                  Cancel
                </button>
                {editing !== null ? (
                  <button onClick={saveEdit} className="rounded-md bg-accent px-3 py-1.5 text-[13px] font-semibold text-white hover:bg-accent-dark">
                    Update link
                  </button>
                ) : (
                  <button
                    onClick={addLink}
                    disabled={!hasTarget}
                    className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-[13px] font-semibold text-white hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Link2 size={14} aria-hidden /> Add link
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {linkMode && links.length > 0 && (
        <section className="rounded-lg border border-line bg-surface" aria-label="Links">
          <h2 className="border-b border-line px-4 py-2 text-[13px] font-semibold">Links</h2>
          <ul className={`divide-y divide-line ${SECTION_SCROLL}`}>
            {links.map((l, i) => (
              <li key={`${l.start}-${l.end}`} className="flex items-center gap-3 px-4 py-2 text-[13px]">
                <button onClick={() => onSpan(i)} className="min-w-0 flex-1 text-left hover:text-accent">
                  <span className="line-clamp-1 break-words">“{l.quote}”</span>
                  <span className="text-[12px] text-ink-muted">{describeTarget(l)}</span>
                </button>
                <button onClick={() => removeLink(i)} aria-label={`Delete link ${i + 1}`} className="rounded p-1 text-ink-muted hover:bg-paper hover:text-danger">
                  <X size={16} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
