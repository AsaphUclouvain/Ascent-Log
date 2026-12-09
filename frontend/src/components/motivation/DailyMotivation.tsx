"use client";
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

/** The day's quote as one quiet italic line (used in the home greeting). */
export default function DailyMotivation() {
  const { data, isError, refetch, isFetching } = useDailyMotivation();
  const shown = isError || !data ? pickFallback() : data;
  return (
    <div className="flex items-center gap-2 min-w-0 text-[13px] text-ink-muted">
      <p className="truncate italic" title={`"${shown.quote}" — ${shown.author}`}>
        &ldquo;{shown.quote.replace(/^["“”\s]+|["“”\s]+$/g, "")}&rdquo; <span className="not-italic">— {shown.author}</span>
      </p>
      <button
        onClick={() => refetch()}
        disabled={isFetching}
        title="New quote"
        aria-label="New quote"
        className="shrink-0 w-6 h-6 rounded-full inline-flex items-center justify-center hover:text-ink hover:bg-white transition disabled:opacity-40"
      >
        <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d="M21 12a9 9 0 1 1-2.64-6.36" strokeLinecap="round" />
          <path d="M21 3v6h-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </div>
  );
}
