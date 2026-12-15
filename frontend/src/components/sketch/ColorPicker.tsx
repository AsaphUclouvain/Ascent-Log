"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { COLORS, COLOR_KEYS, INK, PAPER, type ColorKey } from "@/lib/sketch";
import { placePopup } from "./placePopup";

/** No colour first, then the palette: the same choices in the row and in the popup. */
const CHOICES: { key: ColorKey | undefined; name: string; fill: string; stroke: string }[] = [
  { key: undefined, name: "No colour", fill: PAPER, stroke: INK },
  ...COLOR_KEYS.map((key) => ({ key, name: COLORS[key].name, fill: COLORS[key].fill, stroke: COLORS[key].stroke })),
];

function Dot({ fill, stroke, big = false }: { fill: string; stroke: string; big?: boolean }) {
  return <span className={`${big ? "h-5 w-5" : "h-4 w-4"} rounded-full border-[1.5px]`} style={{ background: fill, borderColor: stroke }} />;
}

const ring = (on: boolean) => (on ? "ring-2 ring-ink/70 ring-offset-1 ring-offset-surface" : "hover:ring-2 hover:ring-line-strong");

/**
 * The colour of what is selected. From `sm` up, every colour sits in the bar, one tap each.
 * On a phone the bar shows only the current colour; tapping it opens a small palette that
 * closes once a colour is picked, or on a tap outside or Escape.
 * `value` null means the selection mixes colours: nothing is marked as current.
 */
export default function ColorPicker({ value, onPick, label }: { value: ColorKey | undefined | null; onPick: (c: ColorKey | undefined) => void; label: string }) {
  const current = value === null ? null : CHOICES.find((c) => c.key === value) ?? CHOICES[0];
  return (
    <div className="flex items-center gap-0.5" role="group" aria-label={label}>
      <span className="mr-1 text-ink-muted">{label}</span>
      <div className="hidden items-center gap-0.5 sm:flex" data-testid="sketch-colour-row">
        {CHOICES.map((c) => (
          <button key={c.name} type="button" title={c.name} aria-label={c.name} aria-pressed={value === c.key} onClick={() => onPick(c.key)} className={`inline-flex h-7 w-7 items-center justify-center rounded-full ${ring(value === c.key)}`}>
            <Dot fill={c.fill} stroke={c.stroke} />
          </button>
        ))}
      </div>
      <CompactPicker current={current} value={value} onPick={onPick} label={label} />
    </div>
  );
}

function CompactPicker({ current, value, onPick, label }: {
  current: (typeof CHOICES)[number] | null;
  value: ColorKey | undefined | null;
  onPick: (c: ColorKey | undefined) => void;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  const close = (refocus: boolean) => {
    setOpen(false);
    setAt(null);
    if (refocus) trigger.current?.focus();
  };

  // Under the trigger, kept inside the screen; above it when there is no room below. Placed
  // again when the bar scrolls sideways or the screen turns, so it stays with its button.
  const place = () => {
    if (trigger.current && panel.current) {
      setAt(placePopup(trigger.current.getBoundingClientRect(), panel.current.getBoundingClientRect(), window.innerWidth, window.innerHeight));
    }
  };
  useLayoutEffect(() => { if (open) place(); }, [open]);

  // Focus goes to the current colour once the popup is placed (a hidden popup takes no focus).
  const placed = at !== null;
  useEffect(() => {
    if (!placed) return;
    const first = panel.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]') ?? panel.current?.querySelector<HTMLButtonElement>("button");
    first?.focus();
  }, [placed]);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!panel.current?.contains(t) && !trigger.current?.contains(t)) close(false);
    };
    // Escape closes the popup only; the capture listener runs before the dialog's own key handler.
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      close(true);
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", key, true);
    document.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", key, true);
      document.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [open]);

  return (
    <div className="sm:hidden">
      <button
        ref={trigger}
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={`${label}: ${current ? current.name : "mixed"}. Change`}
        title={`${label}: ${current ? current.name : "mixed"}`}
        onClick={() => (open ? close(false) : setOpen(true))}
        data-testid="sketch-colour-trigger"
        className={`inline-flex h-10 w-10 items-center justify-center rounded-full ${open ? "ring-2 ring-ink/70" : "ring-1 ring-line-strong"}`}
      >
        {current ? <Dot fill={current.fill} stroke={current.stroke} big />
          : <span className="h-5 w-5 rounded-full border-[1.5px] border-ink-muted" style={{ background: `conic-gradient(${COLOR_KEYS.map((k) => COLORS[k].stroke).join(",")})` }} />}
      </button>
      {open && createPortal(
        <div
          ref={panel}
          role="group"
          aria-label={`${label} choices`}
          data-testid="sketch-colour-popup"
          style={{ position: "fixed", left: at?.left ?? 0, top: at?.top ?? 0, visibility: at ? "visible" : "hidden" }}
          className="z-[60] grid grid-cols-3 gap-1 rounded-xl border border-line bg-surface p-2 shadow-lg"
        >
          {CHOICES.map((c) => (
            <button
              key={c.name}
              type="button"
              title={c.name}
              aria-label={c.name}
              aria-pressed={value === c.key}
              onClick={() => { onPick(c.key); close(true); }}
              className={`inline-flex h-11 w-11 items-center justify-center rounded-full ${ring(value === c.key)}`}
            >
              <Dot fill={c.fill} stroke={c.stroke} big />
            </button>
          ))}
        </div>,
        document.body,
      )}
    </div>
  );
}
