"use client";
import { useEffect } from "react";

export function longDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

/**
 * A small warning when the open problem's redo is not due yet: you can practise
 * it freely, but the attempt won't be logged. Closes itself after a few seconds.
 */
export function RedoLockToast({ dueDate, onClose }: { dueDate: string; onClose: () => void }) {
  useEffect(() => {
    const t = window.setTimeout(onClose, 7000);
    return () => window.clearTimeout(t);
  }, [onClose]);

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed z-50 left-1/2 -translate-x-1/2 top-[64px] w-[calc(100%-24px)] max-w-[440px] rounded-lg border border-line bg-white shadow-lg px-4 py-3 flex items-start gap-3 animate-slide-down"
    >
      <svg className="shrink-0 mt-0.5" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#E8590C" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" />
      </svg>
      <p className="text-[13px] text-ink-muted leading-relaxed flex-1">
        <span className="font-semibold text-ink">Already in your redo queue.</span> It comes back on{" "}
        <span className="font-medium text-ink">{longDate(dueDate)}</span>. Practise all you like, but this attempt won&apos;t be logged.
      </p>
      <button onClick={onClose} aria-label="Dismiss" className="shrink-0 w-6 h-6 rounded hover:bg-paper text-ink-muted inline-flex items-center justify-center">✕</button>
    </div>
  );
}
