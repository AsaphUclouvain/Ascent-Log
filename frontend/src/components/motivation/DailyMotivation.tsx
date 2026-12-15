"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

type Line = { quote: string; author: string };

/**
 * The day's quote on the home page. GET /motivation/today is the same all day;
 * the refresh button asks GET /motivation/random for another one. A failed
 * fetch never shows an error: a small local pool below fills in.
 */

const FALLBACK_QUOTES: { quote: string; author: string }[] = [
  { quote: "The tier you needed today is not the tier you'll need in six months.", author: "this app" },
  { quote: "Documented and slow beats fast and forgotten by next week.", author: "this app" },
  { quote: "A redo isn't a setback. It's the schedule working as designed.", author: "this app" },
  { quote: "You don't need to feel ready. You need to start the intake timer.", author: "this app" },
  { quote: "Unresolved and revisiting tomorrow is still forward motion.", author: "this app" },
  { quote: "The pattern that decayed is just the pattern that's due, not the one you failed.", author: "this app" },
  { quote: "Every tier-4 today is raw material for a tier-0 later.", author: "this app" },
  { quote: "Missed a day. The log absorbs it. Open the queue and continue.", author: "this app" },
];

function msUntilNextLocalMidnight(): number {
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
  return next.getTime() - now.getTime();
}

function pickFallback(): Line {
  const dayIndex = Math.floor(Date.now() / 86400000); // stable per calendar day, not random per render
  return FALLBACK_QUOTES[dayIndex % FALLBACK_QUOTES.length];
}

function toLine(data: { quote?: string; author?: string | null } | null | undefined): Line {
  if (!data?.quote) throw new Error("motivation response missing quote");
  return { quote: data.quote, author: data.author || "unknown" };
}

function useDailyMotivation() {
  return useQuery({
    queryKey: ["motivation", "today"],
    queryFn: async () => toLine(await api.motivationToday()),
    staleTime: msUntilNextLocalMidnight(),
    retry: 1,
  });
}

/** The day's quote as quiet italic text that wraps to show all of it (used in the home greeting). */
export default function DailyMotivation() {
  const { data, isError } = useDailyMotivation();
  const [another, setAnother] = useState<Line | null>(null);
  const [loading, setLoading] = useState(false);
  const shown = another ?? (isError || !data ? pickFallback() : data);
  const nextQuote = async () => {
    setLoading(true);
    try {
      setAnother(toLine(await api.motivationRandom()));
    } catch {
      // keep the current line; motivation never interrupts the page
    } finally {
      setLoading(false);
    }
  };
  return (
    <div className="flex items-start gap-2 min-w-0 text-[13px] leading-5 text-ink-muted">
      <p className="min-w-0 flex-1 break-words italic">
        &ldquo;{shown.quote.replace(/^["“”\s]+|["“”\s]+$/g, "")}&rdquo; <span className="not-italic">—&nbsp;{shown.author}</span>
      </p>
      <button
        onClick={nextQuote}
        disabled={loading}
        title="New quote"
        aria-label="New quote"
        className="shrink-0 -my-0.5 w-6 h-6 rounded-full inline-flex items-center justify-center hover:text-ink hover:bg-surface transition disabled:opacity-40"
      >
        <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d="M21 12a9 9 0 1 1-2.64-6.36" strokeLinecap="round" />
          <path d="M21 3v6h-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </div>
  );
}
