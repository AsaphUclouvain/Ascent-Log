"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useToolboxTopics } from "@/lib/queries";
import ApiErrorBanner from "@/components/ui/ApiErrorBanner";
import { SkeletonList } from "@/components/ui/Skeleton";

const STATUS_CLASS: Record<string, string> = {
  "New": "bg-paper text-ink-muted border-line",
  "Needs review": "tier-4",
  "Practiced": "tier-2",
  "Reliable": "tier-0",
};

function fmtDate(iso?: string | null) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString();
  } catch {
    return "—";
  }
}

export default function ToolboxPage() {
  const { data, isLoading, error, refetch } = useToolboxTopics();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [dueOnly, setDueOnly] = useState(false);

  const topics = useMemo(() => data ?? [], [data]);
  const categories = useMemo(
    () => ["All", ...Array.from(new Set(topics.map((t) => t.category))).sort()],
    [topics]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return topics.filter((t) => {
      if (category !== "All" && t.category !== category) return false;
      if (dueOnly && !t.due_for_review) return false;
      if (q && !(`${t.name} ${t.slug} ${t.description}`.toLowerCase().includes(q))) return false;
      return true;
    });
  }, [topics, search, category, dueOnly]);

  if (error) {
    return (
      <div className="space-y-4">
        <ApiErrorBanner error={(error as any).message || String(error)} onRetry={() => refetch()} />
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div>
          <div className="mono text-[11px] tracking-[0.18em] uppercase text-ink-muted">Python fundamentals toolbox</div>
          <h1 className="text-[26px] font-serif font-semibold leading-none mt-1">Practice Shelf</h1>
        </div>
        <SkeletonList rows={8} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="animate-fade-in-up">
        <div className="mono text-[11px] tracking-[0.18em] uppercase text-ink-muted">
          Python fundamentals toolbox — {topics.length} topics
        </div>
        <h1 className="text-[26px] font-serif font-semibold leading-none mt-1">Practice Shelf</h1>
        <p className="text-sm text-ink-muted mt-2 max-w-[60ch]">
          Small implementation exercises, repeated until automatic. Pick a topic, write it from memory, run the tests.
        </p>
      </div>

      <div className="rounded-[14px] border border-line bg-white p-4 animate-fade-in-up stagger-1">
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search topics…"
            aria-label="Search topics"
            className="flex-1 rounded-xl border border-line bg-paper px-3 py-2 text-sm outline-none focus:bg-white focus:border-ink"
          />
          <label className="inline-flex items-center gap-2 text-sm text-ink-muted px-1 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={dueOnly}
              onChange={(e) => setDueOnly(e.target.checked)}
              className="accent-[#1A1A18]"
            />
            Due for review only
          </label>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Filter by category">
          {categories.map((c) => (
            <button
              key={c}
              onClick={() => setCategory(c)}
              className={`rounded-full px-3 py-1 text-xs mono border transition hover-lift ${
                category === c ? "bg-ink text-white border-ink" : "bg-paper border-line hover:bg-white"
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-[14px] border border-dashed border-line bg-paper py-16 text-center mono text-sm text-ink-muted animate-fade-in">
          {topics.length === 0 ? "No topics available." : "No topics match — clear the search or filters."}
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 gap-3">
          {filtered.map((t, idx) => (
            <Link
              key={t.slug}
              href={`/toolbox/${t.slug}`}
              className="rounded-[14px] border border-line bg-white p-4 transition hover-lift animate-fade-in block"
              style={{ animationDelay: `${Math.min(idx * 30, 300)}ms` }}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="mono text-[11px] tracking-widest uppercase text-ink-muted">{t.category}</div>
                <span className={`mono text-[11px] border rounded-full px-2 py-0.5 whitespace-nowrap ${STATUS_CLASS[t.status ?? "New"] ?? STATUS_CLASS["New"]}`}>
                  {t.status ?? "New"}
                </span>
              </div>
              <div className="font-serif font-semibold text-[17px] mt-1">{t.name}</div>
              <div className="text-sm text-ink-muted leading-relaxed mt-1">{t.description}</div>
              <div className="mono text-[11px] text-ink-muted mt-2">
                {t.attempts_count ?? 0} attempt{(t.attempts_count ?? 0) !== 1 ? "s" : ""} • last {fmtDate(t.last_practiced_at)}
                {t.due_for_review ? " • due" : ""}
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
