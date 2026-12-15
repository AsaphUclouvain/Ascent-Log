"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import {
  ArrowRight, Circle, Eraser, Highlighter, ImageDown, Minus, MousePointer2, Plus, Spline, Square, Trash2, Undo2, X,
} from "lucide-react";
import {
  CELL, EMPTY_SKETCH, MARK_STROKE, SKETCH_DRAFT_KEY, addCell, addNode, appendCell, bounds, centerOf, clampRadius,
  connect, drawingMarkup, edgeAt, edgeEnds, parseSketch, removeItem, shapeAt, snapCell, updateEdge, updateShape,
  type Sketch, type SketchShape,
} from "@/lib/sketch";
import { sketchToPng } from "@/lib/sketchImage";
import { ButtonBusy } from "@/components/ui/Spinner";

type Tool = "select" | "node" | "cell" | "line";
type Selection = { type: "shape" | "edge"; id: string } | null;
type Drag =
  | { mode: "move"; id: string; dx: number; dy: number; recorded: boolean }
  | { mode: "resize"; id: string; recorded: boolean };

const TOOLS: { key: Tool; label: string; icon: ReactNode; hint: string }[] = [
  { key: "select", label: "Move", icon: <MousePointer2 size={14} />, hint: "Drag a shape to move it. Tap one to edit it." },
  { key: "node", label: "Circle", icon: <Circle size={14} />, hint: "Tap the canvas to add a node." },
  { key: "cell", label: "Square", icon: <Square size={14} />, hint: "Tap to add a cell. Cells dropped beside each other join into an array." },
  { key: "line", label: "Line", icon: <Spline size={14} />, hint: "Tap one shape, then another, to join them." },
];

const HISTORY_CAP = 100;
const iconBtn =
  "inline-flex h-8 items-center justify-center gap-1.5 rounded-md px-2 text-[12px] font-medium text-ink-muted hover:bg-paper hover:text-ink disabled:opacity-40 disabled:pointer-events-none";

function readDraft(): Sketch {
  if (typeof window === "undefined") return EMPTY_SKETCH;
  return parseSketch(window.localStorage.getItem(SKETCH_DRAFT_KEY));
}

/** Moves the whole drawing so it starts inside the canvas (a draft drawn on a wider screen). */
function fitInto(sketch: Sketch, width: number, height: number): Sketch {
  const box = bounds(sketch);
  if (!box) return sketch;
  const inside = box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height;
  if (inside) return sketch;
  const dx = 16 - box.x;
  const dy = 16 - box.y;
  return { ...sketch, shapes: sketch.shapes.map((s) => ({ ...s, x: s.x + dx, y: s.y + dy })) };
}

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
}

/**
 * The quick sketch: circles, squares and lines for trees, arrays and linked lists. The drawing
 * is kept as a draft in this browser; "Insert into notes" hands the parent a PNG of it.
 */
export default function SketchDialog({
  onInsert,
  onClose,
}: {
  /** Puts the image in the notes; `width` is the size to show it at (the PNG is drawn at 2x). */
  onInsert: (file: File, width: number) => Promise<void>;
  onClose: () => void;
}) {
  const [sketch, setSketch] = useState<Sketch>(readDraft);
  const [tool, setTool] = useState<Tool>("node");
  const [selected, setSelected] = useState<Selection>(null);
  const [pendingFrom, setPendingFrom] = useState<string | null>(null);
  const [canUndo, setCanUndo] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const svgRef = useRef<SVGSVGElement>(null);
  const labelRef = useRef<HTMLInputElement>(null);
  const sketchRef = useRef(sketch);
  const historyRef = useRef<Sketch[]>([]);
  const dragRef = useRef<Drag | null>(null);
  const coarseRef = useRef(false);
  const labelEditedRef = useRef(false);

  sketchRef.current = sketch;

  useEffect(() => {
    coarseRef.current = window.matchMedia("(pointer: coarse)").matches;
    const rect = svgRef.current?.getBoundingClientRect();
    if (rect) setSketch((s) => fitInto(s, rect.width, rect.height));
  }, []);

  // Typing into another shape is a new Undo step, even when the field kept the focus.
  useEffect(() => { labelEditedRef.current = false; }, [selected?.id]);

  useEffect(() => {
    window.localStorage.setItem(SKETCH_DRAFT_KEY, JSON.stringify(sketch));
  }, [sketch]);

  const record = useCallback(() => {
    historyRef.current = [...historyRef.current.slice(-(HISTORY_CAP - 1)), sketchRef.current];
    setCanUndo(true);
  }, []);

  /** Applies an edit; `undoable` saves the state before it for Undo. */
  const apply = useCallback((next: Sketch, undoable = true) => {
    if (undoable) record();
    sketchRef.current = next;
    setSketch(next);
  }, [record]);

  const undo = useCallback(() => {
    const prev = historyRef.current.pop();
    if (!prev) return;
    setCanUndo(historyRef.current.length > 0);
    sketchRef.current = prev;
    setSketch(prev);
    setPendingFrom(null);
    setSelected((sel) => {
      if (!sel) return sel;
      const exists = sel.type === "shape" ? prev.shapes.some((s) => s.id === sel.id) : prev.edges.some((e) => e.id === sel.id);
      return exists ? sel : null;
    });
  }, []);

  const removeSelected = useCallback(() => {
    if (!selected) return;
    apply(removeItem(sketchRef.current, selected.id));
    setSelected(null);
  }, [apply, selected]);

  const focusLabel = useCallback(() => {
    // On phones the keyboard would cover the canvas after every tap; there the user taps the field.
    if (!coarseRef.current) requestAnimationFrame(() => labelRef.current?.focus());
  }, []);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (isTyping(e.target)) { (e.target as HTMLElement).blur(); return; }
        if (pendingFrom) setPendingFrom(null);
        else if (selected) setSelected(null);
        else onCloseRef.current();
        return;
      }
      if (isTyping(e.target)) return;
      if ((e.key === "Delete" || e.key === "Backspace") && selected) { e.preventDefault(); removeSelected(); }
      else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") { e.preventDefault(); undo(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pendingFrom, selected, removeSelected, undo]);

  function pointFrom(e: ReactPointerEvent): { x: number; y: number; w: number; h: number } {
    const rect = svgRef.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top, w: rect.width, h: rect.height };
  }

  function onPointerDown(e: ReactPointerEvent<SVGSVGElement>) {
    if (e.button !== 0) return;
    const p = pointFrom(e);
    const current = sketchRef.current;
    const slack = e.pointerType === "touch" ? 8 : 0;
    svgRef.current?.setPointerCapture(e.pointerId);
    setError("");

    const handleId = (e.target as Element).getAttribute("data-resize");
    if (handleId) {
      dragRef.current = { mode: "resize", id: handleId, recorded: false };
      return;
    }

    const hit = shapeAt(current, p.x, p.y, slack);
    if (tool === "line") {
      if (!hit) { setPendingFrom(null); return; }
      if (!pendingFrom) { setPendingFrom(hit.id); setSelected({ type: "shape", id: hit.id }); return; }
      const { sketch: next, edge } = connect(current, pendingFrom, hit.id);
      setPendingFrom(null);
      if (edge) { apply(next); setSelected({ type: "edge", id: edge.id }); }
      else setSelected({ type: "shape", id: hit.id });
      return;
    }

    if (hit) {
      // Nodes keep their centre and cells their corner, so the grab offset is from (x, y) for both.
      dragRef.current = { mode: "move", id: hit.id, dx: p.x - hit.x, dy: p.y - hit.y, recorded: false };
      setSelected({ type: "shape", id: hit.id });
      return;
    }

    if (tool === "node" || tool === "cell") {
      const x = Math.min(Math.max(p.x, CELL / 2), p.w - CELL / 2);
      const y = Math.min(Math.max(p.y, CELL / 2), p.h - CELL / 2);
      const added = tool === "node" ? addNode(current, x, y) : addCell(current, x, y);
      const shape = "node" in added ? added.node : added.cell;
      apply(added.sketch);
      setSelected({ type: "shape", id: shape.id });
      focusLabel();
      return;
    }

    const edge = edgeAt(current, p.x, p.y, slack ? 12 : 6);
    setSelected(edge ? { type: "edge", id: edge.id } : null);
  }

  function onPointerMove(e: ReactPointerEvent<SVGSVGElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    const p = pointFrom(e);
    const current = sketchRef.current;
    const shape = current.shapes.find((s) => s.id === drag.id);
    if (!shape) return;
    if (!drag.recorded) { record(); drag.recorded = true; }
    if (drag.mode === "resize" && shape.kind === "node") {
      const r = clampRadius(Math.hypot(p.x - shape.x, p.y - shape.y), shape.label);
      apply(updateShape(current, shape.id, { r }), false);
      return;
    }
    if (drag.mode !== "move") return;
    const x = Math.min(Math.max(p.x - drag.dx, shape.kind === "node" ? shape.r : 0), p.w - (shape.kind === "node" ? shape.r : CELL));
    const y = Math.min(Math.max(p.y - drag.dy, shape.kind === "node" ? shape.r : 0), p.h - (shape.kind === "node" ? shape.r : CELL));
    const at = shape.kind === "cell" ? snapCell(current, x, y, shape.id) : { x: Math.round(x), y: Math.round(y) };
    apply(updateShape(current, shape.id, at), false);
  }

  function onPointerUp(e: ReactPointerEvent<SVGSVGElement>) {
    dragRef.current = null;
    if (svgRef.current?.hasPointerCapture(e.pointerId)) svgRef.current.releasePointerCapture(e.pointerId);
  }

  function onDoubleClick(e: React.MouseEvent<SVGSVGElement>) {
    const rect = svgRef.current!.getBoundingClientRect();
    const hit = shapeAt(sketchRef.current, e.clientX - rect.left, e.clientY - rect.top);
    if (hit) { setSelected({ type: "shape", id: hit.id }); requestAnimationFrame(() => labelRef.current?.focus()); }
  }

  async function insert() {
    setBusy(true);
    setError("");
    try {
      const png = await sketchToPng(sketchRef.current);
      if (!png) return;
      await onInsert(png.file, png.width);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't make the image.");
    } finally {
      setBusy(false);
    }
  }

  const markup = useMemo(() => drawingMarkup(sketch), [sketch]);
  const selShape = selected?.type === "shape" ? sketch.shapes.find((s) => s.id === selected.id) ?? null : null;
  const selEdge = selected?.type === "edge" ? sketch.edges.find((e) => e.id === selected.id) ?? null : null;
  const selEdgeEnds = selEdge ? edgeEnds(sketch, selEdge) : null;
  const pendingShape = pendingFrom ? sketch.shapes.find((s) => s.id === pendingFrom) ?? null : null;
  const empty = sketch.shapes.length === 0;
  const hint = tool === "line" && pendingFrom
    ? "Now tap the shape to join it to."
    : TOOLS.find((t) => t.key === tool)!.hint;

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="sketch-title">
      <button className="absolute inset-0 bg-black/30" onClick={onClose} aria-label="Close" tabIndex={-1} />
      <div className="relative flex h-full w-full flex-col bg-surface shadow-xl sm:h-[min(780px,92vh)] sm:max-w-4xl sm:rounded-xl">
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">
          <h2 id="sketch-title" className="text-[15px] font-semibold text-ink">Quick sketch</h2>
          <button onClick={onClose} aria-label="Close" className="-mr-1 inline-flex h-8 w-8 items-center justify-center rounded-md text-ink-muted hover:bg-paper">
            <X size={16} />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-3 pt-2.5">
          <div className="flex items-center gap-0.5 rounded-lg border border-line bg-paper p-0.5" role="radiogroup" aria-label="Tool">
            {TOOLS.map((t) => (
              <button
                key={t.key}
                type="button"
                role="radio"
                aria-checked={tool === t.key}
                title={t.label}
                onClick={() => { setTool(t.key); setPendingFrom(null); }}
                className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[12px] font-medium transition-colors ${tool === t.key ? "bg-surface text-ink shadow-sm" : "text-ink-muted hover:text-ink"}`}
              >
                {t.icon}<span className="hidden sm:inline">{t.label}</span>
              </button>
            ))}
          </div>
          <div className="flex items-center gap-0.5">
            <button type="button" className={iconBtn} onClick={undo} disabled={!canUndo} title="Undo (Ctrl/Cmd+Z)" aria-label="Undo">
              <Undo2 size={14} /><span className="hidden sm:inline">Undo</span>
            </button>
            <button
              type="button"
              className={iconBtn}
              onClick={() => { apply(EMPTY_SKETCH); setSelected(null); setPendingFrom(null); }}
              disabled={empty}
              title="Clear the canvas (Undo brings it back)"
              aria-label="Clear"
            >
              <Eraser size={14} /><span className="hidden sm:inline">Clear</span>
            </button>
          </div>
        </div>

        <div className="flex min-h-[44px] flex-wrap items-center gap-2 px-3 py-1.5 text-[12px]" aria-live="polite">
          {selShape ? (
            <>
              <label className="flex min-w-0 items-center gap-1.5">
                <span className="text-ink-muted">Value</span>
                <input
                  ref={labelRef}
                  value={selShape.label}
                  onFocus={() => { labelEditedRef.current = false; }}
                  onChange={(e) => {
                    // One Undo step per round of typing, saved at its first key.
                    apply(updateShape(sketchRef.current, selShape.id, { label: e.target.value.slice(0, 24) }), !labelEditedRef.current);
                    labelEditedRef.current = true;
                  }}
                  placeholder={selShape.kind === "node" ? "e.g. 8 or 3, 7" : "e.g. 5"}
                  className="h-8 w-28 rounded-md border border-line-strong px-2 text-[13px] text-ink focus:outline-none focus:ring-2 focus:ring-accent/30 sm:w-36"
                />
              </label>
              {selShape.kind === "node" ? (
                <div className="flex items-center gap-0.5" aria-label="Size">
                  <button type="button" className={iconBtn} title="Smaller" aria-label="Smaller" onClick={() => apply(updateShape(sketch, selShape.id, { r: selShape.r - 4 }))}><Minus size={14} /></button>
                  <span className="w-8 text-center tabular-nums text-ink-muted" title="Radius">{selShape.r}</span>
                  <button type="button" className={iconBtn} title="Bigger" aria-label="Bigger" onClick={() => apply(updateShape(sketch, selShape.id, { r: selShape.r + 4 }))}><Plus size={14} /></button>
                </div>
              ) : (
                <button type="button" className={iconBtn} title="Add a cell at the end of this row" aria-label="Add cell" onClick={() => {
                  const { sketch: next, cell } = appendCell(sketch, selShape.id);
                  if (!cell) return;
                  apply(next);
                  setSelected({ type: "shape", id: cell.id });
                  focusLabel();
                }}>
                  <Plus size={14} />Cell
                </button>
              )}
              <button
                type="button"
                className={`${iconBtn} ${selShape.mark ? "bg-accent-soft text-accent-dark hover:bg-accent-soft/70 hover:text-accent-dark" : ""}`}
                aria-pressed={selShape.mark}
                aria-label="Highlight"
                title="Highlight (the current node, a pointer, a visited cell)"
                onClick={() => apply(updateShape(sketch, selShape.id, { mark: !selShape.mark }))}
              >
                <Highlighter size={14} /><span className="hidden sm:inline">Highlight</span>
              </button>
              <button type="button" className={iconBtn} title="Delete (Del)" aria-label="Delete" onClick={removeSelected}><Trash2 size={14} /></button>
            </>
          ) : selEdge ? (
            <>
              <button
                type="button"
                className={`${iconBtn} ${selEdge.arrow ? "bg-paper text-ink" : ""}`}
                aria-pressed={selEdge.arrow}
                onClick={() => apply(updateEdge(sketch, selEdge.id, { arrow: !selEdge.arrow }))}
              >
                <ArrowRight size={14} />Arrow
              </button>
              <button type="button" className={iconBtn} title="Delete (Del)" aria-label="Delete" onClick={removeSelected}><Trash2 size={14} /></button>
            </>
          ) : (
            <p className="text-ink-muted">{hint}</p>
          )}
        </div>

        <div className="relative mx-3 min-h-0 flex-1 overflow-hidden rounded-lg border border-line bg-[radial-gradient(#E5E7EB_1px,transparent_1px)] [background-size:16px_16px]">
          <svg
            ref={svgRef}
            className={`absolute inset-0 h-full w-full touch-none select-none ${tool === "select" ? "cursor-default" : "cursor-crosshair"}`}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onDoubleClick={onDoubleClick}
            aria-label="Sketch canvas"
            data-testid="sketch-canvas"
          >
            {selEdgeEnds && (
              <line x1={selEdgeEnds.a.x} y1={selEdgeEnds.a.y} x2={selEdgeEnds.b.x} y2={selEdgeEnds.b.y} stroke={MARK_STROKE} strokeOpacity={0.3} strokeWidth={8} strokeLinecap="round" />
            )}
            <g dangerouslySetInnerHTML={{ __html: markup }} />
            {pendingShape && <Outline shape={pendingShape} dashed={false} />}
            {selShape && selShape.id !== pendingFrom && <Outline shape={selShape} dashed />}
            {selShape?.kind === "node" && tool !== "line" && (
              <circle
                data-resize={selShape.id}
                cx={selShape.x + selShape.r}
                cy={selShape.y}
                r={6}
                fill="#FFFFFF"
                stroke={MARK_STROKE}
                strokeWidth={1.5}
                className="cursor-ew-resize"
              >
                <title>Drag to resize</title>
              </circle>
            )}
          </svg>
          {empty && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6 text-center text-[13px] text-ink-muted">
              <p>Pick Circle or Square and tap here. Join shapes with Line.</p>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3">
          <p className="text-[12px] text-ink-muted">{error ? <span className="text-red-600" role="alert">{error}</span> : "Kept in this browser until you clear it."}</p>
          <div className="ml-auto flex items-center gap-2">
            <button type="button" onClick={onClose} className="px-3 py-1.5 text-sm font-medium text-ink-muted hover:text-ink">Close</button>
            <button
              type="button"
              onClick={insert}
              disabled={empty || busy}
              className="inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-1.5 text-sm font-medium text-white hover:bg-accent-dark disabled:opacity-50 disabled:pointer-events-none"
            >
              {busy ? <ButtonBusy text="Inserting" /> : <><ImageDown size={14} />Insert into notes</>}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** The ring around the selected shape (dashed) or the first end of a new line (solid). */
function Outline({ shape, dashed }: { shape: SketchShape; dashed: boolean }) {
  const common = { fill: "none", stroke: MARK_STROKE, strokeWidth: 1.5, strokeDasharray: dashed ? "4 3" : undefined, pointerEvents: "none" as const };
  if (shape.kind === "node") return <circle cx={shape.x} cy={shape.y} r={shape.r + 5} {...common} />;
  const c = centerOf(shape);
  return <rect x={c.x - CELL / 2 - 4} y={c.y - CELL / 2 - 4} width={CELL + 8} height={CELL + 8} rx={4} {...common} />;
}
