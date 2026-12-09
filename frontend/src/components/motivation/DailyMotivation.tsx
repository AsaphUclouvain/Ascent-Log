"use client";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { API_URL } from "@/lib/api";

/**
 * Daily Motivation — a slim strip pulling one motivational line per day
 * from your own backend (proxying whatever external provider you wire up
 * server-side — calling a third-party quotes API directly from the browser
 * usually hits CORS, so route it through your API instead).
 *
 * Expected contract from your backend, GET `${API_URL}/motivation/today`:
 *   { quote: string, author: string }
 *
 * A minimal FastAPI sketch, if useful:
 *
 *   _cache: dict = {}  # {date: {"quote": ..., "author": ...}}
 *
 *   @router.get("/motivation/today")
 *   def motivation_today():
 *       today = date.today().isoformat()
 *       if today in _cache:
 *           return _cache[today]
 *       try:
 *           r = httpx.get("https://zenquotes.io/api/today", timeout=5)
 *           q = r.json()[0]
 *           result = {"quote": q["q"], "author": q["a"]}
 *       except Exception:
 *           result = random.choice(FALLBACK_QUOTES)  # small curated list server-side too
 *       _cache[today] = result
 *       return result
 *
 * This component NEVER shows an error state for a failed fetch — motivation
 * is low-stakes and shouldn't interrupt the page with a red banner. On
 * failure it silently falls back to a small local pool below instead.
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

function pickFallback(): { quote: string; author: string } {
  const dayIndex = Math.floor(Date.now() / 86400000); // stable per calendar day, not random per render
  return FALLBACK_QUOTES[dayIndex % FALLBACK_QUOTES.length];
}

async function fetchDailyMotivation(): Promise<{ quote: string; author: string }> {
  // Primary: backend quotes DB populated via backfill_quotes.py (hf.co/datasets/asuender/motivational-quotes)
  // Endpoint is deterministic per day (cached) — see backend/app/routers/motivation.py
  const res = await fetch(`${API_URL}/motivation/today`, { credentials: "include" });
  if (!res.ok) throw new Error(`motivation fetch failed: ${res.status}`);
  const data = await res.json();
  // backend returns {quote, author, id}; quotable.io returned {content, author} — normalize both
  const quote = data?.quote || data?.content || data?.q;
  const author = data?.author || data?.a || "unknown";
  if (!quote) throw new Error("motivation response missing quote");
  return { quote, author };
}

export function useDailyMotivation() {
  return useQuery({
    queryKey: ["motivation", "today"],
    queryFn: fetchDailyMotivation,
    staleTime: msUntilNextLocalMidnight(),
    retry: 1,
  });
}

function getRandomBackgroundClass(): string {
  return `bg-paired-${Math.floor(Math.random() * 40) + 1}`;
}

export default function DailyMotivation() {
  const { data, isLoading, isError, refetch, isFetching } = useDailyMotivation();
  const shown = isError || !data ? pickFallback() : data;
  // const [backgroundClass, setBackgroundClass] = useState("bg-paired-1");

  // useEffect(() => {
  //   setBackgroundClass(getRandomBackgroundClass());
  // }, []);

  return (
    <div className={`rounded-[14px] ${getRandomBackgroundClass()} bg-no-repeat bg-cover border border-line px-4 py-3 sm:px-5 sm:py-3.5 flex items-center gap-2 sm:gap-3 animate-fade-in-up hover-lift`}>
      <div className="flex-1 min-w-0">
        {isLoading ? (
          <div className="h-4 w-2/3 bg-paper rounded animate-pulse" />
        ) : (
          <div className="flex flex-col items-center gap-3 sm:gap-5 p-3 sm:p-5">
            <div className="relative w-full">
              <p className="text-[22px] sm:text-[32px] md:text-[40px] leading-snug truncate sm:whitespace-normal sm:truncate-0 text-center">
                <span
                  className="absolute -top-1 sm:-top-2 md:-top-[10px] left-0 mono text-[22px] sm:text-[32px] md:text-[40px] leading-none text-teal-600"
                  aria-hidden="true"
                >
                  {shown.quote[0]}
                </span>
                {shown.quote.slice(1, -1)}
                <span
                  className="absolute -bottom-3 sm:-bottom-5 md:-bottom-[30px] right-0 mono text-[22px] sm:text-[32px] md:text-[40px] leading-none text-teal-600"
                  aria-hidden="true"
                >
                  {shown.quote[shown.quote.length - 1]}
                </span>
              </p>
            </div>
            <span className="mono text-[12px] sm:text-[15px] block text-right mt-1">
              ~ {shown.author}
            </span>
          </div>
        )}
      </div>
      <button
        onClick={() => refetch()}
        disabled={isFetching}
        title="New quote"
        aria-label="Refresh motivation"
        className="shrink-0 w-6 h-6 sm:w-7 sm:h-7 rounded-full border border-line flex items-center justify-center text-ink-muted hover:text-ink hover:bg-paper transition disabled:opacity-40"
      >
        <svg
          viewBox="0 0 24 24"
          width="12"
          height="12"
          className="sm:w-[14px] sm:h-[14px]"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="M21 12a9 9 0 1 1-2.64-6.36" strokeLinecap="round" />
          <path d="M21 3v6h-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </div>
  );
}