"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import {
  Circle, ClipboardPaste, Eraser, Grid3x3, ImageDown, MousePointer2, Redo2, Spline, Square, Table, Type, Undo2, X,
} from "lucide-react";
import {
  CELL, COLORS, EMPTY_SKETCH, GRID, INDEX_GAP, TABLE_COLS, TABLE_ROWS, SKETCH_DRAFT_KEY, addCell, addNode, addTable, addText, bounds, cellSize,
  addLine, centerOf, connect, copyItems, drawingMarkup, drawnBoxOf, edgeAt, edgeEnds, endOf, GROUP_PAD, groupFrame, insideGroup, itemsInBox, movableIds, moveItems, parseSketch,
  pasteItems, removeItems, reorderShapes, scaleItems, selectionBox, setLineEnd, shapeAt, snapCell, snapToGrid, tableCellAt,
  JOIN_REACH, JOIN_REACH_TOUCH, joinTargetAt,
  type ArrowHead, type Box, type LineSide, type Point, type Sketch, type SketchShape,
} from "@/lib/sketch";
import { sketchToPng } from "@/lib/sketchImage";
import { ButtonBusy } from "@/components/ui/Spinner";
import SketchInspector, { HeadPicker, iconBtn } from "./SketchInspector";
import { useSketchHistory } from "./useSketchHistory";
import { NOTHING, many, only, prune, resolve, toggle, type Selection } from "./selection";
import { PASTE_STEP, copyToClipboard, hasClipboard, nextPaste } from "./clipboard";
import { editValue, keyIntent, writeValue } from "./typeToEdit";

type Tool = "select" | "node" | "cell" | "table" | "text" | "line";

/** A drag in progress. `base` is the sketch when it started; each move redraws from it. */
type Drag =
  | { mode: "move"; base: Sketch; ids: string[]; start: Point; anchor: SketchShape | Point; moved: boolean }
  /** Dragging one end of a line; `fresh` is a line the press just drew, already one Undo step. */
  | { mode: "end"; base: Sketch; id: string; side: LineSide; moved: boolean; fresh: boolean; reach: number }
  | { mode: "scale"; base: Sketch; ids: string[]; box: Box; moved: boolean }
  | { mode: "area"; start: { x: number; y: number }; add: string[] };

const TOOLS: { key: Tool; label: string; icon: ReactNode; hint: string }[] = [
  { key: "select", label: "Select", icon: <MousePointer2 size={14} />, hint: "Drag over shapes to select, then drag inside the frame to move. Shift-click adds one. Drag a line's round ends to turn or join it." },
  { key: "node", label: "Circle", icon: <Circle size={14} />, hint: "Tap the canvas to add a node." },
  { key: "cell", label: "Square", icon: <Square size={14} />, hint: "Tap to add a cell. Cells dropped beside each other join into an array." },
  { key: "table", label: "Table", icon: <Table size={14} />, hint: "Tap to add a table for a matrix, a DP table or an array with indices." },
  { key: "text", label: "Text", icon: <Type size={14} />, hint: "Tap to add a label: a pointer like i, left or head, or a note." },
  { key: "line", label: "Line", icon: <Spline size={14} />, hint: "Tap two shapes to join them, or drag on empty space for a line of its own. Hold Ctrl/Cmd to keep an end off a shape." },
];

const MARK = COLORS.orange.stroke;
const EDGE_PAD = 4;

/** How far from a shape a dragged line end joins it: further for a finger. */
const joinReach = (e: ReactPointerEvent) => (e.pointerType === "touch" ? JOIN_REACH_TOUCH : JOIN_REACH);

/** A tap on empty space with Line draws a flat line this long, to turn and stretch by its ends. */
const LINE_LEN = 96;
/** A drawn line shorter than this is a tap: the flat line stays. */
const TAP_MOVE = 8;
/** A free end within this many degrees of flat, upright or 45 degrees settles on it. */
const ANGLE_SNAP = 6;

/**
 * Where a dragged line end goes: within ANGLE_SNAP of a multiple of 45 degrees from the other
 * end it turns onto it (Shift: always), so straight lines are easy without a ruler.
 */
function settleAngle(p: Point, other: Point, always: boolean): Point {
  const dx = p.x - other.x;
  const dy = p.y - other.y;
  const len = Math.hypot(dx, dy);
  if (len === 0) return p;
  const angle = Math.atan2(dy, dx);
  const step = Math.PI / 4;
  const near = Math.round(angle / step) * step;
  if (!always && Math.abs(angle - near) > (ANGLE_SNAP * Math.PI) / 180) return p;
  return { x: other.x + Math.cos(near) * len, y: other.y + Math.sin(near) * len };
}

function readDraft(): Sketch {
  if (typeof window === "undefined") return EMPTY_SKETCH;
  return parseSketch(window.localStorage.getItem(SKETCH_DRAFT_KEY));
}

/** Moves the whole drawing so it starts inside the canvas (a draft drawn on a wider screen). */
function fitInto(sketch: Sketch, width: number, height: number): Sketch {
  const box = bounds(sketch);
  if (!box || (box.x >= 0 && box.y >= 0 && box.x + box.w <= width && box.y + box.h <= height)) return sketch;
  return moveItems(sketch, [...sketch.shapes, ...sketch.edges].map((i) => i.id), 16 - box.x, 16 - box.y);
}

/** The move (dx, dy) cut short so `box` stays inside a canvas of the given size. */
function keepInside(box: Box | null, dx: number, dy: number, w: number, h: number): { dx: number; dy: number } {
  if (!box) return { dx, dy };
  const lim = (d: number, lo: number, len: number, max: number) => Math.min(Math.max(d, EDGE_PAD - lo), Math.max(EDGE_PAD - lo, max - EDGE_PAD - lo - len));
  return { dx: lim(dx, box.x, box.w, w), dy: lim(dy, box.y, box.h, h) };
}

/** A new table's top-left corner: at the tap, moved in so the table and its numbers fit. */
function tableCorner(at: { x: number; y: number }, w: number, h: number): [number, number] {
  const lo = INDEX_GAP + EDGE_PAD;
  return [
    Math.max(lo, Math.min(at.x, w - CELL * TABLE_COLS - EDGE_PAD)),
    Math.max(lo, Math.min(at.y, h - CELL * TABLE_ROWS - EDGE_PAD)),
  ];
}

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
}

const normBox = (a: { x: number; y: number }, b: { x: number; y: number }): Box =>
  ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });

/**
 * The quick sketch, for the pictures data-structure problems need: trees and graphs (circles,
 * lines with arrowheads and weights), arrays and linked lists (squares), matrices and DP
 * tables (tables with indices) and pointer names (text). The drawing is kept as a draft in this
 * browser; "Insert into notes" hands the parent a PNG of it.
 */
export default function SketchDialog({
  onInsert,
  onClose,
}: {
  /** Puts the image in the notes; `width` is the size to show it at (the PNG is drawn at 2x). */
  onInsert: (file: File, width: number) => Promise<void>;
  onClose: () => void;
}) {
  const { sketch, ref: sketchRef, apply, record, undo, redo, canUndo, canRedo } = useSketchHistory(readDraft);
  const [tool, setTool] = useState<Tool>("select");
  const [selection, setSelection] = useState<Selection>(NOTHING);
  const [pendingFrom, setPendingFrom] = useState<string | null>(null);
  const [newHead, setNewHead] = useState<ArrowHead>("none");
  const [snap, setSnap] = useState(false);
  const [area, setArea] = useState<Box | null>(null);
  /** The shape a dragged line end would join if let go now. */
  const [endTarget, setEndTarget] = useState<string | null>(null);
  const [canPaste, setCanPaste] = useState(hasClipboard);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const svgRef = useRef<SVGSVGElement>(null);
  const labelRef = useRef<HTMLInputElement>(null);
  const dragRef = useRef<Drag | null>(null);
  const coarseRef = useRef(false);
  const selRef = useRef(selection);
  selRef.current = selection;

  useEffect(() => {
    coarseRef.current = window.matchMedia("(pointer: coarse)").matches;
    const rect = svgRef.current?.getBoundingClientRect();
    if (rect) apply(fitInto(sketchRef.current, rect.width, rect.height), false);
  }, [apply, sketchRef]);

  useEffect(() => {
    window.localStorage.setItem(SKETCH_DRAFT_KEY, JSON.stringify(sketch));
    // Undo, Redo and deletes can remove what was selected.
    setSelection((sel) => prune(sketch, sel));
    setPendingFrom((id) => (id && sketch.shapes.some((s) => s.id === id) ? id : null));
  }, [sketch]);

  const canvasSize = () => {
    const rect = svgRef.current?.getBoundingClientRect();
    return { w: rect?.width ?? 0, h: rect?.height ?? 0 };
  };

  // One Undo step per round of typing, wherever it starts (a key on the canvas or the value
  // field): the first change of each round saves the state before it.
  const typingRef = useRef(false);
  const typingTarget = `${selection.ids.join(",")}:${selection.cell}`;
  useEffect(() => { typingRef.current = false; }, [typingTarget]);
  const typed = useCallback((next: Sketch) => { apply(next, !typingRef.current); typingRef.current = true; }, [apply]);

  const focusLabel = useCallback(() => {
    // On phones the keyboard would cover the canvas after every tap; there the user taps the field.
    if (!coarseRef.current) requestAnimationFrame(() => labelRef.current?.focus());
  }, []);

  const removeSelected = useCallback(() => {
    if (selRef.current.ids.length === 0) return;
    apply(removeItems(sketchRef.current, selRef.current.ids));
    setSelection(NOTHING);
  }, [apply, sketchRef]);

  const copySelected = useCallback(() => {
    if (copyToClipboard(sketchRef.current, selRef.current.ids)) setCanPaste(true);
  }, [sketchRef]);

  /** Adds a part at an offset, kept inside the canvas, and selects it. */
  const place = useCallback((part: Sketch, offset: number) => {
    const { w, h } = canvasSize();
    const d = keepInside(bounds(part), offset, offset, w, h);
    const { sketch: next, ids } = pasteItems(sketchRef.current, part, d.dx, d.dy);
    apply(next);
    setSelection(many(ids));
  }, [apply, sketchRef]);

  const paste = useCallback(() => {
    const next = nextPaste();
    if (next) place(next.part, next.offset);
  }, [place]);

  const duplicate = useCallback(() => {
    const part = copyItems(sketchRef.current, selRef.current.ids);
    if (part.shapes.length || part.edges.length) place(part, PASTE_STEP);
  }, [place, sketchRef]);

  const nudge = useCallback((dx: number, dy: number) => {
    const ids = movableIds(sketchRef.current, selRef.current.ids);
    if (!ids.length) return;
    const { w, h } = canvasSize();
    const d = keepInside(selectionBox(sketchRef.current, ids), dx, dy, w, h);
    apply(moveItems(sketchRef.current, ids, d.dx, d.dy));
  }, [apply, sketchRef]);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (isTyping(e.target)) (e.target as HTMLElement).blur();
        else if (pendingFrom) setPendingFrom(null);
        else if (selRef.current.ids.length) setSelection(NOTHING);
        else onCloseRef.current();
        return;
      }
      if (isTyping(e.target)) return;
      // Typing with one value selected writes it, as in a spreadsheet cell (D89).
      const intent = keyIntent(e, e.target instanceof HTMLButtonElement);
      if (intent && editValue(sketchRef.current, selRef.current) !== null && labelRef.current) {
        const field = labelRef.current;
        if (intent !== "compose") e.preventDefault();
        // A key on the canvas starts a new round of typing: one Undo step of its own.
        typingRef.current = false;
        // A dead key or an input method: the browser writes the composed character into the
        // field, which has focus by then.
        if (intent !== "edit") typed(writeValue(sketchRef.current, selRef.current, intent === "replace" ? e.key : ""));
        field.focus();
        if (intent === "edit") field.setSelectionRange(field.value.length, field.value.length);
        return;
      }
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();
      const run = (fn: () => void) => { e.preventDefault(); fn(); };
      if (key === "delete" || key === "backspace") run(removeSelected);
      else if (mod && key === "z") run(e.shiftKey ? redo : undo);
      else if (mod && key === "y") run(redo);
      else if (mod && key === "c") run(copySelected);
      else if (mod && key === "x") run(() => { copySelected(); removeSelected(); });
      else if (mod && key === "v") run(paste);
      else if (mod && key === "d") run(duplicate);
      else if (mod && key === "a") run(() => { setTool("select"); setSelection(many([...sketchRef.current.shapes, ...sketchRef.current.edges].map((i) => i.id))); });
      else if (!mod && (key === "]" || key === "[")) run(() => apply(reorderShapes(sketchRef.current, selRef.current.ids, key === "]" ? "front" : "back")));
      else if (key.startsWith("arrow") && selRef.current.ids.length) {
        const step = e.shiftKey ? GRID : 1;
        const [dx, dy] = { arrowleft: [-step, 0], arrowright: [step, 0], arrowup: [0, -step], arrowdown: [0, step] }[key] ?? [0, 0];
        run(() => nudge(dx, dy));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pendingFrom, removeSelected, undo, redo, copySelected, paste, duplicate, nudge, apply, typed, sketchRef]);

  function pointFrom(e: { clientX: number; clientY: number }) {
    const rect = svgRef.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  /** Selects just this shape; for a table, also the cell under `p`. */
  function selectOnly(hit: SketchShape, p: { x: number; y: number }) {
    setSelection(only(hit.id, hit.kind === "table" ? tableCellAt(hit, p.x, p.y) : -1));
  }

  /** Selects a shape on press: a table also remembers which cell was pressed. */
  function pick(hit: SketchShape, p: { x: number; y: number }, shift: boolean): string[] {
    const sel = selRef.current;
    if (shift) { const next = toggle(sel, hit.id); setSelection(next); return next.ids; }
    if (sel.ids.includes(hit.id) && sel.ids.length > 1) return sel.ids;
    selectOnly(hit, p);
    return [hit.id];
  }

  function onPointerDown(e: ReactPointerEvent<SVGSVGElement>) {
    if (e.button !== 0) return;
    const p = pointFrom(e);
    const current = sketchRef.current;
    const slack = e.pointerType === "touch" ? 8 : 0;
    svgRef.current?.setPointerCapture(e.pointerId);
    setError("");

    const target = e.target as Element;
    if (target.hasAttribute("data-scale")) {
      const ids = movableIds(current, selRef.current.ids);
      const box = selectionBox(current, ids);
      if (box && box.w + box.h > 0) dragRef.current = { mode: "scale", base: current, ids, box, moved: false };
      return;
    }
    const endSide = target.getAttribute("data-end") as LineSide | null;
    if (endSide && selRef.current.ids.length === 1) {
      dragRef.current = { mode: "end", base: current, id: selRef.current.ids[0], side: endSide, moved: false, fresh: false, reach: joinReach(e) };
      return;
    }
    // A press anywhere inside a selected group's frame (empty space, a line or a shape) moves the
    // whole group. Shift keeps adding or removing one item; outside the frame clears as before.
    if (tool === "select" && !e.shiftKey && insideGroup(current, selRef.current.ids, p.x, p.y, slack)) {
      const ids = movableIds(current, selRef.current.ids);
      const anchor = current.shapes.find((s) => ids.includes(s.id)) ?? p;
      dragRef.current = { mode: "move", base: current, ids, start: p, anchor, moved: false };
      return;
    }
    const hit = shapeAt(current, p.x, p.y, slack);

    if (tool === "line") {
      if (!hit && pendingFrom) { setPendingFrom(null); return; }
      if (!hit) {
        // Empty space: a line of its own. A tap leaves a flat line; a drag sets its other end.
        const { w } = canvasSize();
        const start = snap ? { x: snapToGrid(p.x), y: snapToGrid(p.y) } : p;
        const endX = start.x + LINE_LEN <= w - EDGE_PAD ? start.x + LINE_LEN : start.x - LINE_LEN;
        const { sketch: next, edge } = addLine(current, start, { x: endX, y: start.y }, newHead);
        if (!edge) return;
        apply(next);
        setSelection(only(edge.id));
        dragRef.current = { mode: "end", base: next, id: edge.id, side: "to", moved: false, fresh: true, reach: joinReach(e) };
        return;
      }
      if (!pendingFrom) { setPendingFrom(hit.id); setSelection(only(hit.id)); return; }
      const { sketch: next, edge } = connect(current, pendingFrom, hit.id, newHead);
      setPendingFrom(null);
      if (edge) { apply(next); setSelection(only(edge.id)); } else setSelection(only(hit.id));
      return;
    }
    if (hit) {
      const ids = movableIds(current, pick(hit, p, e.shiftKey));
      if (ids.includes(hit.id)) dragRef.current = { mode: "move", base: current, ids, start: p, anchor: hit, moved: false };
      return;
    }
    if (tool === "select") {
      const edge = edgeAt(current, p.x, p.y, slack ? 12 : 6);
      if (edge && e.shiftKey) { setSelection(toggle(selRef.current, edge.id)); return; }
      if (edge) {
        // A line selects; one with a free end also moves when dragged (a group moves by its frame, above).
        setSelection(only(edge.id));
        if (movableIds(current, [edge.id]).length) dragRef.current = { mode: "move", base: current, ids: [edge.id], start: p, anchor: edgeEnds(current, edge)!.a, moved: false };
        return;
      }
      // Empty canvas: an area selection. It never adds a shape, whatever the drag.
      dragRef.current = { mode: "area", start: p, add: e.shiftKey ? selRef.current.ids : [] };
      if (!e.shiftKey) setSelection(NOTHING);
      return;
    }
    const { w, h } = canvasSize();
    const at = snap && tool !== "cell" ? { x: snapToGrid(p.x), y: snapToGrid(p.y) } : p;
    const x = Math.min(Math.max(at.x, CELL / 2), w - CELL / 2);
    const y = Math.min(Math.max(at.y, CELL / 2), h - CELL / 2);
    const added = tool === "node" ? addNode(current, x, y)
      : tool === "cell" ? addCell(current, x, y)
      : tool === "text" ? addText(current, x, y)
      : addTable(current, ...tableCorner(at, w, h));
    apply(added.sketch);
    setSelection(only(added.shape.id, added.shape.kind === "table" ? 0 : -1));
    focusLabel();
  }

  function onPointerMove(e: ReactPointerEvent<SVGSVGElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    const p = pointFrom(e);
    if (drag.mode === "area") {
      const box = normBox(drag.start, p);
      setArea(box);
      setSelection(many(Array.from(new Set([...drag.add, ...itemsInBox(sketchRef.current, box)]))));
      return;
    }
    if (drag.mode === "end") { dragEnd(drag, p, e.shiftKey, e.ctrlKey || e.metaKey); return; }
    if (!drag.moved) { record(); drag.moved = true; }
    if (drag.mode === "scale") {
      const { box } = drag;
      // How far the corner is along the box's diagonal: 1 where it started.
      const k = ((p.x - box.x) * box.w + (p.y - box.y) * box.h) / (box.w * box.w + box.h * box.h);
      apply(scaleItems(drag.base, drag.ids, { x: box.x, y: box.y }, k), false);
      return;
    }
    const { w, h } = canvasSize();
    let dx = p.x - drag.start.x;
    let dy = p.y - drag.start.y;
    const { anchor } = drag;
    if (drag.ids.length === 1 && "kind" in anchor && anchor.kind === "cell") {
      // A lone cell joins the array it is dropped beside.
      const at = snapCell(drag.base, anchor.x + dx, anchor.y + dy, cellSize(anchor), anchor.id);
      dx = at.x - anchor.x;
      dy = at.y - anchor.y;
    } else if (snap) {
      dx = snapToGrid(anchor.x + dx) - anchor.x;
      dy = snapToGrid(anchor.y + dy) - anchor.y;
    }
    const d = keepInside(selectionBox(drag.base, drag.ids), Math.round(dx), Math.round(dy), w, h);
    apply(moveItems(drag.base, drag.ids, d.dx, d.dy), false);
  }

  /**
   * The shape a dragged line end joins: the one under the pointer or the nearest within reach of
   * its outline (D94), never the shape at the line's other end. Ctrl/Cmd held keeps the end free.
   */
  function joinTarget(drag: Extract<Drag, { mode: "end" }>, p: Point, free: boolean): string | null {
    const edge = drag.base.edges.find((x) => x.id === drag.id);
    if (!edge || free) return null;
    const other = endOf(edge, drag.side === "from" ? "to" : "from");
    return joinTargetAt(drag.base, p, drag.reach, [typeof other === "string" ? other : undefined])?.id ?? null;
  }

  /** Moves a line's end to the pointer: on the grid with snapping, settled on a straight angle near one. */
  function dragEnd(drag: Extract<Drag, { mode: "end" }>, p: Point, shift: boolean, free: boolean) {
    const edge = drag.base.edges.find((x) => x.id === drag.id);
    if (!edge) return;
    const otherEnd = endOf(edge, drag.side === "from" ? "to" : "from");
    const otherShape = typeof otherEnd === "string" ? drag.base.shapes.find((s) => s.id === otherEnd) : undefined;
    const other = otherShape ? centerOf(otherShape) : (otherEnd as Point | undefined);
    if (!other) return;
    // A fresh line follows only once the drag is longer than a tap.
    if (drag.fresh && !drag.moved && Math.hypot(p.x - other.x, p.y - other.y) < TAP_MOVE) return;
    if (!drag.moved) { if (!drag.fresh) record(); drag.moved = true; }
    const { w, h } = canvasSize();
    let q = snap ? { x: snapToGrid(p.x), y: snapToGrid(p.y) } : p;
    q = settleAngle(q, other, shift);
    q = { x: Math.min(Math.max(q.x, EDGE_PAD), w - EDGE_PAD), y: Math.min(Math.max(q.y, EDGE_PAD), h - EDGE_PAD) };
    // Near a shape the end already sits on it while you drag, so you see where it lands.
    const join = joinTarget(drag, p, free);
    apply(setLineEnd(drag.base, drag.id, drag.side, join ?? q), false);
    setEndTarget(join);
  }

  function onPointerUp(e: ReactPointerEvent<SVGSVGElement>) {
    // A line end let go near a shape is already joined to it (dragEnd); it follows the shape from now on.
    setEndTarget(null);
    dragRef.current = null;
    setArea(null);
    if (svgRef.current?.hasPointerCapture(e.pointerId)) svgRef.current.releasePointerCapture(e.pointerId);
  }

  function onDoubleClick(e: React.MouseEvent<SVGSVGElement>) {
    const p = pointFrom(e);
    const hit = shapeAt(sketchRef.current, p.x, p.y);
    if (!hit) return;
    selectOnly(hit, p);
    requestAnimationFrame(() => labelRef.current?.focus());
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

  const markup = useMemo(() => drawingMarkup(sketch, { placeholders: true }), [sketch]);
  const { shapes: selShapes, edges: selEdges, table, cell } = resolve(sketch, selection);
  const movable = movableIds(sketch, selection.ids);
  const groupBox = tool !== "line" && !area ? selectionBox(sketch, movable) : null;
  const scalable = movable.length > 1 || (selShapes.length === 1 && selShapes[0].kind !== "text");
  /** One line selected: its two ends get round handles to turn, stretch or re-join it. */
  const lineEnds = selEdges.length === 1 && selShapes.length === 0 && !area && (tool === "select" || tool === "line") ? edgeEnds(sketch, selEdges[0]) : null;
  const frame = groupBox ? groupFrame(sketch, selection.ids) : null;
  const pendingShape = pendingFrom ? sketch.shapes.find((s) => s.id === pendingFrom) ?? null : null;
  const targetShape = endTarget ? sketch.shapes.find((s) => s.id === endTarget) ?? null : null;
  const empty = sketch.shapes.length === 0 && sketch.edges.length === 0;
  const hint = tool === "line" && pendingFrom ? "Now tap the shape to join it to." : TOOLS.find((t) => t.key === tool)!.hint;

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="sketch-title">
      <button className="absolute inset-0 bg-black/30" onClick={onClose} aria-label="Close" tabIndex={-1} />
      <div className="relative flex h-full w-full flex-col bg-surface shadow-xl sm:h-[min(820px,94vh)] sm:max-w-5xl sm:rounded-xl">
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
                aria-label={t.label}
                onClick={() => { setTool(t.key); setPendingFrom(null); }}
                className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[12px] font-medium transition-colors ${tool === t.key ? "bg-surface text-ink shadow-sm" : "text-ink-muted hover:text-ink"}`}
              >
                {t.icon}<span className="hidden lg:inline">{t.label}</span>
              </button>
            ))}
          </div>
          <div className="flex items-center gap-0.5">
            <button type="button" className={`${iconBtn} ${snap ? "bg-paper text-ink" : ""}`} onClick={() => setSnap((v) => !v)} aria-pressed={snap} title="Snap to grid" aria-label="Snap to grid">
              <Grid3x3 size={14} /><span className="hidden sm:inline">Snap</span>
            </button>
            <button type="button" className={iconBtn} onClick={paste} disabled={!canPaste} title="Paste (Ctrl/Cmd+V)" aria-label="Paste"><ClipboardPaste size={14} /></button>
            <button type="button" className={iconBtn} onClick={undo} disabled={!canUndo} title="Undo (Ctrl/Cmd+Z)" aria-label="Undo"><Undo2 size={14} /></button>
            <button type="button" className={iconBtn} onClick={redo} disabled={!canRedo} title="Redo (Ctrl/Cmd+Shift+Z)" aria-label="Redo"><Redo2 size={14} /></button>
            <button
              type="button"
              className={iconBtn}
              onClick={() => { apply(EMPTY_SKETCH); setSelection(NOTHING); }}
              disabled={empty}
              title="Clear the canvas (Undo brings it back)"
              aria-label="Clear"
            >
              <Eraser size={14} /><span className="hidden sm:inline">Clear</span>
            </button>
          </div>
        </div>
        {/* One row that scrolls sideways, so the canvas never jumps when the selection changes. */}
        <div className="flex h-12 shrink-0 items-center gap-x-3 overflow-x-auto whitespace-nowrap px-3 text-[12px] [scrollbar-width:thin] [&>*]:shrink-0" aria-live="polite" data-testid="sketch-inspector">
          <SketchInspector
            sketch={sketch}
            selection={selection}
            setSelection={setSelection}
            apply={apply}
            typed={typed}
            labelRef={labelRef}
            hint={hint}
            idle={tool === "line" ? <><HeadPicker value={newHead} onPick={setNewHead} /><p className="line-clamp-2 whitespace-normal leading-snug text-ink-muted">{hint}</p></> : undefined}
            onCopy={copySelected}
            onDuplicate={duplicate}
            onDelete={removeSelected}
          />
        </div>
        {/* White in both themes: it is the picture the notes get. */}
        <div className="relative mx-3 min-h-0 flex-1 overflow-hidden rounded-lg border border-line bg-white bg-[radial-gradient(#E5E7EB_1px,transparent_1px)] [background-size:16px_16px]">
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
            {selEdges.map((e) => {
              const ends = edgeEnds(sketch, e);
              return ends && <line key={e.id} x1={ends.a.x} y1={ends.a.y} x2={ends.b.x} y2={ends.b.y} stroke={MARK} strokeOpacity={0.3} strokeWidth={9} strokeLinecap="round" />;
            })}
            <g dangerouslySetInnerHTML={{ __html: markup }} />
            {selShapes.map((s) => <Outline key={s.id} shape={s} />)}
            {table && cell >= 0 && (
              <rect
                x={table.x + (cell % table.cols) * table.size} y={table.y + Math.floor(cell / table.cols) * table.size}
                width={table.size} height={table.size} fill={MARK} fillOpacity={0.12} stroke={MARK} strokeWidth={2} pointerEvents="none"
              />
            )}
            {pendingShape && <Outline shape={pendingShape} solid />}
            {targetShape && <g data-testid="sketch-join-target"><Outline shape={targetShape} solid /></g>}
            {lineEnds && (["from", "to"] as const).map((side) => {
              const at = side === "from" ? lineEnds.a : lineEnds.b;
              return (
                <g key={side} className="cursor-move">
                  {/* A wider invisible ring, so a finger finds the end. */}
                  <circle data-end={side} cx={at.x} cy={at.y} r={14} fill="transparent" />
                  <circle data-end={side} data-testid={`sketch-line-${side}`} cx={at.x} cy={at.y} r={5.5} fill="#FFFFFF" stroke={MARK} strokeWidth={1.75} />
                </g>
              );
            })}
            {groupBox && scalable && (
              <>
                {frame && <rect x={frame.x} y={frame.y} width={frame.w} height={frame.h} rx={6} fill={MARK} fillOpacity={0} stroke={MARK} strokeOpacity={0.5} strokeWidth={1} pointerEvents={tool === "select" ? "all" : "none"} className="cursor-move" data-testid="sketch-group-frame" />}
                <rect
                  data-scale
                  x={groupBox.x + groupBox.w + GROUP_PAD - 7} y={groupBox.y + groupBox.h + GROUP_PAD - 7} width={14} height={14} rx={3}
                  fill="#FFFFFF" stroke={MARK} strokeWidth={1.5} className="cursor-nwse-resize"
                >
                  <title>Drag to resize</title>
                </rect>
              </>
            )}
            {area && <rect x={area.x} y={area.y} width={area.w} height={area.h} fill={MARK} fillOpacity={0.08} stroke={MARK} strokeWidth={1} strokeDasharray="4 3" pointerEvents="none" data-testid="sketch-area" />}
          </svg>
          {empty && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6 text-center text-[13px] text-ink-muted">
              <p>Pick a shape and tap here. Line joins two shapes, or draws on its own on empty space. Drag over things with Select to move them together.</p>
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

/** The dashed ring around a selected shape, or the solid one around the first end of a new line. */
function Outline({ shape, solid = false }: { shape: SketchShape; solid?: boolean }) {
  const common = { fill: "none", stroke: MARK, strokeWidth: 1.5, strokeDasharray: solid ? undefined : "4 3", pointerEvents: "none" as const };
  if (shape.kind === "node") return <circle cx={shape.x} cy={shape.y} r={shape.r + 5} {...common} />;
  const b = drawnBoxOf(shape);
  return <rect x={b.x - 4} y={b.y - 4} width={b.w + 8} height={b.h + 8} rx={4} {...common} />;
}
