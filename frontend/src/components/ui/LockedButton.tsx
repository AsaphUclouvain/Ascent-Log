"use client";
import { useEffect, useId, useRef, useState } from "react";

/**
 * A button that can't be used yet, with the reason in a small bubble under it.
 * The bubble floats over the page, so it never pushes the layout around. It shows
 * on mouse hover and keyboard focus, and on a tap or click (touch screens have no
 * hover); a tap closes it again by itself after a few seconds.
 *
 * The button is `aria-disabled`, not `disabled`: a disabled button gets no hover,
 * focus or click events, so it could never explain itself.
 */
export default function LockedButton({ label, hint, className = "" }: { label: string; hint: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const tipId = useId();
  const timer = useRef<number | null>(null);

  const clearTimer = () => {
    if (timer.current != null) window.clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => clearTimer, []);

  const show = (autoHide: boolean) => {
    clearTimer();
    setOpen(true);
    if (autoHide) timer.current = window.setTimeout(() => setOpen(false), 4000);
  };
  const hide = () => {
    clearTimer();
    setOpen(false);
  };

  return (
    <span className="relative inline-flex">
      <button
        type="button"
        aria-disabled="true"
        aria-describedby={tipId}
        onClick={() => show(true)}
        onPointerEnter={(e) => { if (e.pointerType === "mouse") show(false); }}
        onPointerLeave={(e) => { if (e.pointerType === "mouse") hide(); }}
        onFocus={() => show(false)}
        onBlur={hide}
        onKeyDown={(e) => { if (e.key === "Escape") hide(); }}
        className={`opacity-40 cursor-not-allowed ${className}`}
      >
        {label}
      </button>
      <span
        id={tipId}
        role="tooltip"
        className={`absolute right-0 top-full z-30 mt-1.5 whitespace-nowrap rounded-md bg-ink px-2.5 py-1.5 text-[12px] font-medium text-on-ink shadow-lg transition-opacity duration-150 pointer-events-none ${open ? "opacity-100 visible" : "opacity-0 invisible"}`}
      >
        {hint}
      </span>
    </span>
  );
}
