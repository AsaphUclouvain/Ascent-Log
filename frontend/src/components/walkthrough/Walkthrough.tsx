"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Link2, Trash2, X } from "lucide-react";
import { highlightLines, languageLabel } from "@/lib/highlight";
import {
  type CodeLink,
  describeLines,
  overlappingLink,
  segmentText,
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

/** What Review mode lights up: one link (from its span) or one line (and every span that explains it). */
type Focus = { kind: "link"; index: number } | { kind: "line"; line: number } | null;

/** Character offset of a DOM point inside `root`, counting only its text (= the explanation). */
function textOffset(root: HTMLElement, node: Node, offset: number): number {
  const range = document.createRange();
  range.selectNodeContents(root);
  range.setEnd(node, offset);
  return range.toString().length;
}

/** Scrolls `scroller` so `el` is in view, without moving the page around it. */
function revealIn(scroller: HTMLElement | null, el: HTMLElement | null | undefined) {
  if (!scroller || !el) return;
  const box = scroller.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  const pad = 24;
  if (r.top < box.top + pad) scroller.scrollTop -= box.top + pad - r.top;
  else if (r.bottom > box.bottom - pad) scroller.scrollTop += Math.min(r.bottom - (box.bottom - pad), r.top - box.top - pad);
}

const explainedBy = (line: number, parts: number) =>
  `Line ${line} · explained by ${parts === 1 ? "1 part" : `${parts} parts`} of the explanation`;

const toggle = (lines: number[], n: number) =>
  lines.includes(n) ? lines.filter((x) => x !== n) : [...lines, n].sort((a, b) => a - b);

/**
 * The optimized explanation and its code side by side, with links between them.
 * Review: tap a linked part of the explanation to light its lines green, or a
 * line to light the parts that explain it. Link: select words, tap lines, Add link.
 */
export default function Walkthrough({ notes, code, language, links, onChange, initialMode = "review" }: WalkthroughProps) {
  const [mode, setMode] = useState<WalkthroughMode>(initialMode);
  const [focus, setFocus] = useState<Focus>(null);
  // Link mode: the span being linked (new) or the link being edited, and its lines.
  const [pendingSpan, setPendingSpan] = useState<{ start: number; end: number } | null>(null);
  const [pendingLines, setPendingLines] = useState<number[]>([]);
  const [editing, setEditing] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const editingRef = useRef(editing);
  editingRef.current = editing;

  const textRef = useRef<HTMLDivElement>(null);
  const textScrollRef = useRef<HTMLDivElement>(null);
  const codeScrollRef = useRef<HTMLDivElement>(null);
  const lineRefs = useRef<(HTMLDivElement | null)[]>([]);
  const spanRefs = useRef<Map<number, HTMLElement>>(new Map());

  const { lines: lineHtml, language: shownLanguage } = useMemo(() => highlightLines(code, language), [code, language]);
  const segments = useMemo(() => {
    if (!pendingSpan) return segmentText(notes, links);
    // The span being linked shows as its own segment (-1) until it becomes a link.
    return segmentText(notes, [...links, { ...pendingSpan, quote: "", lines: [] }]).map((s) =>
      s.link === links.length ? { ...s, link: -1 } : s
    );
  }, [notes, links, pendingSpan]);

  const linkedLines = useMemo(() => new Set(links.flatMap((l) => l.lines)), [links]);

  const resetDraft = useCallback(() => {
    setPendingSpan(null);
    setPendingLines([]);
    setEditing(null);
    window.getSelection()?.removeAllRanges();
  }, []);

  const switchMode = (next: WalkthroughMode) => {
    setMode(next);
    setFocus(null);
    setNotice(null);
    resetDraft();
  };

  // Link mode: a text selection inside the explanation becomes the span to link.
  useEffect(() => {
    if (mode !== "link") return;
    const onSelection = () => {
      const root = textRef.current;
      const sel = window.getSelection();
      if (!root || !sel || sel.isCollapsed || sel.rangeCount === 0) return;
      const range = sel.getRangeAt(0);
      if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) return;
      const span = trimSpan(notes, textOffset(root, range.startContainer, range.startOffset), textOffset(root, range.endContainer, range.endOffset));
      if (!span) return;
      const hit = overlappingLink(links, span);
      if (hit !== -1) {
        setNotice("That overlaps a part that is already linked. Tap the linked part to change its lines.");
        return;
      }
      setNotice(null);
      if (editingRef.current !== null) {
        // Leaving a link's edit for a new span: its lines are not the new span's.
        setEditing(null);
        setPendingLines([]);
      }
      setPendingSpan(span);
    };
    document.addEventListener("selectionchange", onSelection);
    return () => document.removeEventListener("selectionchange", onSelection);
  }, [mode, notes, links]);

  // Review mode: bring what lit up into view in the other pane.
  useEffect(() => {
    if (focus?.kind === "link") {
      const first = links[focus.index]?.lines[0];
      if (first) revealIn(codeScrollRef.current, lineRefs.current[first - 1]);
    } else if (focus?.kind === "line") {
      const index = links.findIndex((l) => l.lines.includes(focus.line));
      if (index !== -1) revealIn(textScrollRef.current, spanRefs.current.get(index));
    }
  }, [focus, links]);

  const lineIsLit = (n: number) => {
    if (mode === "link") return editing !== null || pendingSpan ? pendingLines.includes(n) : false;
    if (focus?.kind === "link") return links[focus.index]?.lines.includes(n) ?? false;
    return focus?.kind === "line" && focus.line === n;
  };
  const spanIsLit = (index: number) => {
    if (mode === "link") return index === -1 || index === editing;
    if (focus?.kind === "link") return focus.index === index;
    return focus?.kind === "line" && (links[index]?.lines.includes(focus.line) ?? false);
  };

  const onSpan = (index: number) => {
    if (mode === "review") {
      setFocus((f) => (f?.kind === "link" && f.index === index ? null : { kind: "link", index }));
      return;
    }
    // A tap (not the end of a drag) on a linked part opens it for editing.
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed) return;
    setPendingSpan(null);
    setNotice(null);
    setEditing(index);
    setPendingLines(links[index].lines);
  };

  const onLine = (n: number) => {
    if (mode === "review") {
      if (!linkedLines.has(n)) return;
      setFocus((f) => (f?.kind === "line" && f.line === n ? null : { kind: "line", line: n }));
      return;
    }
    if (!pendingSpan && editing === null) {
      setNotice("First select some words in the explanation.");
      return;
    }
    setNotice(null);
    setPendingLines((lines) => toggle(lines, n));
  };

  const addLink = () => {
    if (!pendingSpan || !pendingLines.length) return;
    const link = { ...pendingSpan, quote: notes.slice(pendingSpan.start, pendingSpan.end), lines: pendingLines };
    onChange([...links, link].sort((a, b) => a.start - b.start));
    resetDraft();
  };
  const saveEdit = () => {
    if (editing === null) return;
    if (!pendingLines.length) return removeLink(editing);
    onChange(links.map((l, i) => (i === editing ? { ...l, lines: pendingLines } : l)));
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
  const drafting = pendingSpan !== null || editing !== null;
  const draftQuote = editing !== null ? links[editing]?.quote : pendingSpan ? notes.slice(pendingSpan.start, pendingSpan.end) : "";

  const reviewHint =
    links.length === 0
      ? "Nothing is linked yet. Switch to Link to connect parts of your explanation to the code."
      : focus?.kind === "link"
        ? describeLines(links[focus.index]?.lines ?? [])
        : focus?.kind === "line"
          ? explainedBy(focus.line, links.filter((l) => l.lines.includes(focus.line)).length)
          : "Tap an underlined part of the explanation, or a marked line of code.";

  return (
    <div className="walkthrough flex min-h-0 flex-col gap-3">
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
                ? "Tap lines to add or remove them from this link."
                : "Now tap the code lines these words explain. Lines don't have to be next to each other."
              : "Select words in the explanation, then tap the lines they explain. Tap a linked part to change it."
            : reviewHint}
        </p>
      </div>

      <div className="grid min-h-0 grid-cols-1 gap-3 lg:grid-cols-2">
        <section className="flex min-h-0 flex-col overflow-hidden rounded-lg border border-line bg-surface" aria-label="Optimized explanation">
          <div className="flex h-10 shrink-0 items-center justify-between border-b border-line bg-surface-2 px-4 text-[13px] font-semibold">
            <span>Optimized explanation</span>
            <span className="text-[12px] font-normal text-ink-muted">{links.length} {links.length === 1 ? "link" : "links"}</span>
          </div>
          <div ref={textScrollRef} className="walkthrough__pane overflow-auto p-4">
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
          <div className="flex h-10 shrink-0 items-center justify-between border-b border-line bg-surface-2 px-4 text-[13px] font-semibold">
            <span>Code</span>
            <span className="text-[12px] font-normal text-ink-muted">{languageLabel(shownLanguage)}</span>
          </div>
          <div ref={codeScrollRef} className="walkthrough__pane walkthrough__code overflow-auto py-2" data-testid="walkthrough-code">
            <div className="hljs min-w-full w-max">
              {lineHtml.map((html, i) => {
                const n = i + 1;
                const lit = lineIsLit(n);
                const linked = linkedLines.has(n);
                const clickable = linkMode || linked;
                return (
                  <div
                    key={n}
                    ref={(el) => {
                      lineRefs.current[i] = el;
                    }}
                    data-line={n}
                    role={clickable ? "button" : undefined}
                    tabIndex={clickable ? 0 : undefined}
                    aria-pressed={clickable ? lit : undefined}
                    aria-label={clickable ? `Line ${n}` : undefined}
                    onClick={() => onLine(n)}
                    onKeyDown={clickable ? activate(() => onLine(n)) : undefined}
                    className={`walkthrough__line flex ${clickable ? "cursor-pointer" : ""} ${lit ? (linkMode ? "walkthrough__line--picked" : "walkthrough__line--lit") : ""}`}
                  >
                    <span className="walkthrough__gutter" aria-hidden>
                      <span className={`walkthrough__dot ${linked ? "walkthrough__dot--on" : ""}`} />
                      {n}
                    </span>
                    <code className="walkthrough__src" dangerouslySetInnerHTML={{ __html: html || " " }} />
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      {linkMode && (notice || drafting) && (
        <div className="walkthrough__bar sticky bottom-0 z-10 rounded-lg border border-line-strong bg-surface p-3 shadow-[0_-4px_16px_rgb(0,0,0,0.08)]" data-testid="walkthrough-bar">
          {notice && <p className="mb-2 text-[13px] text-warn" role="status">{notice}</p>}
          {drafting && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <div className="min-w-0 flex-1 text-[13px]">
                <span className="line-clamp-2 break-words font-medium text-ink">“{draftQuote}”</span>
                <span className="text-ink-muted">{pendingLines.length ? describeLines(pendingLines) : "No lines yet"}</span>
              </div>
              <div className="flex items-center gap-2">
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
                    disabled={!pendingLines.length}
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
                  <span className="text-[12px] text-ink-muted">{describeLines(l.lines)}</span>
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
