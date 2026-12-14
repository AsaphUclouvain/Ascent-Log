import type { CSSProperties, ReactNode } from "react";

/*
 * Loading placeholders. The rule for every page: draw the real layout (cards,
 * headings, tabs, row padding) and put a bone only where data will go, so the
 * page keeps its shape when the data arrives. Static text such as a card title
 * stays real text, not a bone.
 */

/** One grey shape. Size it with classes; all bones share one sweep of light. */
export function Bone({ className = "", style }: { className?: string; style?: CSSProperties }) {
  return <span aria-hidden className={`skeleton-bone block ${className}`} style={style} />;
}

/**
 * A line of text that is not loaded yet. Give it the real text's classes
 * (font size, line height, margins): it takes exactly that line's height, and
 * the bar inside is about as tall as the letters.
 */
export function BoneText({ className = "", w = "100%" }: { className?: string; w?: string | number }) {
  return (
    <span aria-hidden className={`relative block ${className}`}>
      &nbsp;
      <span className="skeleton-bone absolute left-0 top-1/2 h-[0.62em] -translate-y-1/2 rounded" style={{ width: w }} />
    </span>
  );
}

/** The width of the i-th bone in a list, varied so rows don't look stamped. */
export function boneWidth(i: number, min = 45, spread = 35): string {
  return `${min + ((i * 37) % spread)}%`;
}

/** Marks a loading region for screen readers; the bones inside are hidden from them. */
export function Loading({ label, className = "", children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className={className}>
      {children}
    </div>
  );
}
