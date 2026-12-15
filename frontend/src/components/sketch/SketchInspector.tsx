"use client";

import { type KeyboardEvent, type ReactNode, type RefObject } from "react";
import {
  ArrowLeft, ArrowLeftRight, ArrowRight, BringToFront, Copy, CopyPlus, Hash, Minus, Plus, SendToBack, Trash2,
} from "lucide-react";
import {
  COLORS, COLOR_KEYS, EDGE_LABEL_MAX, INK, LABEL_MAX, NODE_R_MAX, NODE_R_MIN, TABLE_MAX, TEXT_MAX, TEXT_MIN, PAPER, appendCell, colorItems, reorderShapes, resizeTable, setTableCell,
  tintTableCell, updateEdges, updateShape,
  type ArrowHead, type ColorKey, type Sketch,
} from "@/lib/sketch";
import { only, resolve, type Selection } from "./selection";

export const iconBtn =
  "inline-flex h-8 min-w-8 items-center justify-center gap-1.5 rounded-md px-2 text-[12px] font-medium text-ink-muted hover:bg-paper hover:text-ink disabled:opacity-40 disabled:pointer-events-none";
const onBtn = "bg-paper text-ink";
const field =
  "h-8 rounded-md border border-line-strong bg-surface px-2 text-[13px] text-ink focus:outline-none focus:ring-2 focus:ring-accent/30";

const HEADS: { key: ArrowHead; label: string; icon: ReactNode }[] = [
  { key: "none", label: "No arrow", icon: <Minus size={14} /> },
  { key: "end", label: "Arrow at the end", icon: <ArrowRight size={14} /> },
  { key: "start", label: "Arrow at the start", icon: <ArrowLeft size={14} /> },
  { key: "both", label: "Arrows at both ends", icon: <ArrowLeftRight size={14} /> },
];

/** A small group of buttons with a quiet label in front, kept together when the bar wraps. */
function Group({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-0.5" role="group" aria-label={label}>
      {label && <span className="mr-1 text-ink-muted">{label}</span>}
      {children}
    </div>
  );
}

export function HeadPicker({ value, mixed, onPick }: { value: ArrowHead | null; mixed?: boolean; onPick: (h: ArrowHead) => void }) {
  return (
    <Group label="Arrow">
      <div className="flex items-center gap-0.5 rounded-lg border border-line bg-paper p-0.5">
        {HEADS.map((h) => (
          <button
            key={h.key}
            type="button"
            title={h.label}
            aria-label={h.label}
            aria-pressed={!mixed && value === h.key}
            onClick={() => onPick(h.key)}
            className={`inline-flex h-7 w-7 items-center justify-center rounded-md ${!mixed && value === h.key ? "bg-surface text-ink shadow-sm" : "text-ink-muted hover:text-ink"}`}
          >
            {h.icon}
          </button>
        ))}
      </div>
    </Group>
  );
}

function Swatches({ value, onPick, label }: { value: ColorKey | undefined | null; onPick: (c: ColorKey | undefined) => void; label: string }) {
  const swatch = "inline-flex h-7 w-7 items-center justify-center rounded-full";
  const ring = (on: boolean) => (on ? "ring-2 ring-ink/70 ring-offset-1 ring-offset-surface" : "hover:ring-2 hover:ring-line-strong");
  return (
    <Group label={label}>
      <button type="button" title="No colour" aria-label="No colour" aria-pressed={value === undefined} onClick={() => onPick(undefined)} className={`${swatch} ${ring(value === undefined)}`}>
        <span className="h-4 w-4 rounded-full border-[1.5px]" style={{ background: PAPER, borderColor: INK }} />
      </button>
      {COLOR_KEYS.map((key) => (
        <button key={key} type="button" title={COLORS[key].name} aria-label={COLORS[key].name} aria-pressed={value === key} onClick={() => onPick(key)} className={`${swatch} ${ring(value === key)}`}>
          <span className="h-4 w-4 rounded-full border-[1.5px]" style={{ background: COLORS[key].fill, borderColor: COLORS[key].stroke }} />
        </button>
      ))}
    </Group>
  );
}

function Stepper({ label, value, onChange, min, max, step = 1 }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number }) {
  return (
    <Group label={label}>
      <button type="button" className={iconBtn} aria-label={`Fewer ${label.toLowerCase()}`} title="Less" disabled={value <= min} onClick={() => onChange(value - step)}><Minus size={14} /></button>
      <span className="w-7 text-center tabular-nums text-ink">{value}</span>
      <button type="button" className={iconBtn} aria-label={`More ${label.toLowerCase()}`} title="More" disabled={value >= max} onClick={() => onChange(value + step)}><Plus size={14} /></button>
    </Group>
  );
}

/** One value shared by every item, or null when they differ. */
function common<T>(values: T[]): T | null {
  return values.length > 0 && values.every((v) => v === values[0]) ? values[0] : null;
}

/**
 * The bar above the canvas for what is selected: its value, size, colour, arrows, table rows
 * and columns, layer order, and copy and delete. With nothing selected it shows the tool's hint.
 */
/** Enter in a value field finishes typing; the next key on the canvas starts a new value. */
function doneOnEnter(e: KeyboardEvent<HTMLInputElement>) {
  if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); }
}

export default function SketchInspector({
  sketch, selection, setSelection, apply, typed, labelRef, hint, idle, onCopy, onDuplicate, onDelete,
}: {
  sketch: Sketch;
  selection: Selection;
  setSelection: (s: Selection) => void;
  apply: (next: Sketch, undoable?: boolean) => void;
  /** Applies a change typed into a value; one Undo step per round of typing. */
  typed: (next: Sketch) => void;
  labelRef: RefObject<HTMLInputElement>;
  hint: string;
  /** Shown in place of the hint when nothing is selected (the new line's arrow picker). */
  idle?: ReactNode;
  onCopy: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const sel = resolve(sketch, selection);

  if (sel.count === 0) {
    return <>{idle ?? <p className="line-clamp-2 whitespace-normal leading-snug text-ink-muted">{hint}</p>}</>;
  }

  const ids = selection.ids;
  const { single, table, cell, shapes, edges } = sel;
  const color = table && cell >= 0
    ? (table.tints[cell] || undefined)
    : common([...shapes.map((s) => s.color), ...edges.map((e) => e.color)]);

  const head = common(edges.map((e) => e.head));
  const allDashed = edges.length > 0 && edges.every((e) => e.dashed);

  return (
    <>
      {single && single.kind !== "table" && (
        <label className="flex min-w-0 items-center gap-1.5">
          <span className="text-ink-muted">{single.kind === "text" ? "Text" : "Value"}</span>
          <input
            ref={labelRef}
            value={single.label}
            maxLength={single.kind === "text" ? LABEL_MAX * 2 : LABEL_MAX}
            onChange={(e) => typed(updateShape(sketch, single.id, { label: e.target.value }))}
            onKeyDown={doneOnEnter}
            placeholder={single.kind === "node" ? "e.g. 8 or 3, 7" : single.kind === "cell" ? "e.g. 5" : "e.g. left, mid"}
            className={`${field} w-28 sm:w-36`}
          />
        </label>
      )}
      {table && (
        <>
          <label className="flex min-w-0 items-center gap-1.5">
            <span className="whitespace-nowrap text-ink-muted">{cell >= 0 ? `Cell ${Math.floor(cell / table.cols)},${cell % table.cols}` : "Cell"}</span>
            <input
              ref={labelRef}
              value={cell >= 0 ? table.cells[cell] : ""}
              disabled={cell < 0}
              maxLength={LABEL_MAX}
              onChange={(e) => typed(setTableCell(sketch, table.id, cell, e.target.value))}
              onKeyDown={(e) => {
                // Enter and Tab walk the table like a spreadsheet: down a column, along a row.
                if (cell < 0 || (e.key !== "Enter" && e.key !== "Tab")) return;
                e.preventDefault();
                const step = e.key === "Enter" ? table.cols : 1;
                const next = (cell + (e.shiftKey ? -step : step) + table.cells.length) % table.cells.length;
                setSelection(only(table.id, next));
                // The next cell's value is selected, so typing replaces it, as in a spreadsheet.
                requestAnimationFrame(() => labelRef.current?.select());
              }}
              placeholder={cell >= 0 ? "value" : "tap a cell"}
              className={`${field} w-20 sm:w-28`}
            />
          </label>
          <Stepper label="Rows" value={table.rows} min={1} max={TABLE_MAX} onChange={(r) => apply(resizeTable(sketch, table.id, r, table.cols))} />
          <Stepper label="Cols" value={table.cols} min={1} max={TABLE_MAX} onChange={(c) => apply(resizeTable(sketch, table.id, table.rows, c))} />
          <button type="button" className={`${iconBtn} ${table.indices ? onBtn : ""}`} aria-pressed={table.indices} title="Row and column numbers" onClick={() => apply(updateShape(sketch, table.id, { indices: !table.indices }))}>
            <Hash size={14} />Index
          </button>
        </>
      )}
      {single?.kind === "node" && (
        <Stepper label="Size" value={single.r} min={NODE_R_MIN} max={NODE_R_MAX} step={4} onChange={(r) => apply(updateShape(sketch, single.id, { r }))} />
      )}
      {single?.kind === "text" && (
        <Stepper label="Size" value={single.size} min={TEXT_MIN} max={TEXT_MAX} step={2} onChange={(size) => apply(updateShape(sketch, single.id, { size }))} />
      )}
      {single?.kind === "cell" && (
        <button type="button" className={iconBtn} title="Add a cell at the end of this row" onClick={() => {
          const { sketch: next, shape } = appendCell(sketch, single.id);
          if (!shape) return;
          apply(next);
          setSelection(only(shape.id));
        }}>
          <Plus size={14} />Cell
        </button>
      )}

      {edges.length > 0 && (
        <HeadPicker
          value={head}
          mixed={head === null}
          onPick={(head) => apply(updateEdges(sketch, edges.map((e) => e.id), { head }))}
        />
      )}
      {edges.length === 1 && shapes.length === 0 && (
        <label className="flex items-center gap-1.5">
          <span className="text-ink-muted">Label</span>
          <input
            ref={labelRef}
            value={edges[0].label ?? ""}
            maxLength={EDGE_LABEL_MAX}
            onChange={(e) => typed(updateEdges(sketch, [edges[0].id], { label: e.target.value || undefined }))}
            onKeyDown={doneOnEnter}
            placeholder="weight"
            className={`${field} w-20`}
          />
        </label>
      )}
      {edges.length > 0 && (
        <button
          type="button"
          className={`${iconBtn} ${allDashed ? onBtn : ""}`}
          aria-pressed={allDashed}
          title="Dashed line (a pointer, an optional link)"
          onClick={() => apply(updateEdges(sketch, edges.map((e) => e.id), { dashed: !allDashed || undefined }))}
        >
          <svg width="16" height="14" viewBox="0 0 16 14" aria-hidden><path d="M1 7h3M7 7h3M13 7h2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
          <span className="hidden sm:inline">Dashed</span>
        </button>
      )}

      <Swatches
        label={table && cell >= 0 ? "Cell colour" : "Colour"}
        value={color}
        onPick={(c) => apply(table && cell >= 0 ? tintTableCell(sketch, table.id, cell, c) : colorItems(sketch, ids, c))}
      />

      <Group label={sel.count > 1 ? `${sel.count} selected` : undefined}>
        {shapes.length > 0 && (
          <>
            <button type="button" className={iconBtn} title="Bring to front (])" aria-label="Bring to front" onClick={() => apply(reorderShapes(sketch, ids, "front"))}><BringToFront size={14} /></button>
            <button type="button" className={iconBtn} title="Send to back ([)" aria-label="Send to back" onClick={() => apply(reorderShapes(sketch, ids, "back"))}><SendToBack size={14} /></button>
          </>
        )}
        {/* A line copies too: alone it lands as a line of its own (copyItems). */}
        <button type="button" className={iconBtn} title="Copy (Ctrl/Cmd+C)" aria-label="Copy" onClick={onCopy}><Copy size={14} /></button>
        <button type="button" className={iconBtn} title="Duplicate (Ctrl/Cmd+D)" aria-label="Duplicate" onClick={onDuplicate}><CopyPlus size={14} /></button>
        <button type="button" className={iconBtn} title="Delete (Del)" aria-label="Delete" onClick={onDelete}><Trash2 size={14} /></button>
      </Group>
    </>
  );
}
