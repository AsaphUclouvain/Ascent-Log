"use client";
import { useEffect } from "react";
import { longDate } from "@/lib/dates";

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
    // The outer box centres it; the inner one animates. One element can't do both:
    // the slide-down animation's transform would replace the centring translate,
    // which pushed the toast off the right edge on phones.
    <div className="fixed z-50 inset-x-0 top-[64px] flex justify-center px-3 pointer-events-none">
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-auto w-full max-w-[440px] rounded-lg border border-line bg-surface shadow-lg px-4 py-3 flex items-start gap-3 animate-slide-down"
    >
      <svg className="shrink-0 mt-0.5" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" />
      </svg>
      <p className="text-[13px] text-ink-muted leading-relaxed flex-1">
        <span className="font-semibold text-ink">Already in your redo queue.</span> It comes back on{" "}
        <span className="font-medium text-ink">{longDate(dueDate)}</span>. Practise all you like, but this attempt won&apos;t be logged.
      </p>
      <button onClick={onClose} aria-label="Dismiss" className="shrink-0 w-6 h-6 rounded hover:bg-paper text-ink-muted inline-flex items-center justify-center">✕</button>
    </div>
    </div>
  );
}
