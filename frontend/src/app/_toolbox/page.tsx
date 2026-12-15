"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useToolboxTopics } from "@/lib/queries";
import ApiErrorBanner from "@/components/ui/ApiErrorBanner";
import { Bone, BoneText, Loading, boneWidth } from "@/components/ui/Skeleton";
import EmptyIcon from "@/components/ui/EmptyIcon";

const STATUS_TEXT: Record<string, string> = {
  "Needs review": "text-accent",
  "Practiced": "text-[#9A6700]",
  "Reliable": "text-[#1A7F37]",
};

function fmtDate(iso?: string | null) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  } catch {
    return "";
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

  const header = (
    <div className="flex flex-wrap items-center gap-3">
      <h1 className="text-[24px] font-bold" title="Small implementations, repeated until automatic">Toolbox</h1>
      {isLoading
        ? <BoneText className="text-[13px] w-14" />
        : <span className="text-[13px] text-ink-muted">{topics.length} drills</span>}
      <div className="flex-1" />
      <label className="inline-flex items-center gap-2 text-[13px] text-ink-muted cursor-pointer select-none">
        <input type="checkbox" checked={dueOnly} onChange={(e) => setDueOnly(e.target.checked)} className="accent-[#E8590C]" />
        Due only
      </label>
      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search"
        aria-label="Search topics"
        className="w-full sm:w-[220px] rounded-md border border-line-strong bg-white px-3 py-1.5 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
      />
    </div>
  );

  if (isLoading) {
    return (
      <Loading label="Loading drills" className="space-y-4">
        {header}
        <div className="flex flex-wrap gap-1.5">
          {CHIP_WIDTHS.map((w, i) => <Bone key={i} className="h-[30px] rounded-full" style={{ width: w }} />)}
        </div>
        <div className="rounded-lg border border-line bg-white overflow-hidden">
          {Array.from({ length: 14 }, (_, i) => (
            <div key={i} className={`${ROW} ${i % 2 ? "bg-[#FBFBFC]" : ""}`}>
              <Bone className="h-3 w-3 rounded-full mx-auto" />
              <div className="min-w-0">
                <BoneText className="text-[14px] font-medium" w={boneWidth(i, 30, 35)} />
                <BoneText className="text-[12px] sm:hidden" w="35%" />
              </div>
              <BoneText className="hidden sm:block text-[13px]" w={boneWidth(i + 2, 45, 40)} />
              <BoneText className="hidden sm:block text-[12px] w-12" />
              <BoneText className="text-[12px] w-14 justify-self-end" />
            </div>
          ))}
        </div>
      </Loading>
    );
  }

  return (
    <div className="space-y-4">
      {header}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by category">
        {categories.map((c) => (
          <button
            key={c}
            onClick={() => setCategory(c)}
            className={`rounded-full px-3 py-1 text-[13px] border transition ${
              category === c ? "bg-ink text-white border-ink" : "bg-white border-line-strong text-ink-muted hover:text-ink"
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      <div className="rounded-lg border border-line bg-white overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyIcon kind="search" label={topics.length === 0 ? undefined : "No matches"} />
        ) : (
          <ul>
            {filtered.map((t, i) => (
              <li key={t.slug}>
                <Link
                  href={`/toolbox/${t.slug}`}
                  title={t.description}
                  className={`${ROW} hover:bg-paper ${i % 2 ? "bg-[#FBFBFC]" : ""}`}
                >
                  <StatusDot status={t.status ?? "New"} />
                  <div className="min-w-0">
                    <div className="text-[14px] font-medium truncate">{t.name}</div>
                    <div className="text-[12px] text-ink-muted truncate sm:hidden">{t.category}</div>
                  </div>
                  <span className="hidden sm:block text-[13px] text-ink-muted truncate">{t.category}</span>
                  <span className={`hidden sm:block text-[12px] ${t.due_for_review && t.status !== "New" ? "text-accent font-medium" : "text-ink-muted"}`}>
                    {t.due_for_review && t.status !== "New" ? "Due" : t.last_practiced_at ? fmtDate(t.last_practiced_at) : ""}
                  </span>
                  <span className={`text-[12px] text-right ${STATUS_TEXT[t.status ?? "New"] ?? "text-ink-muted"}`}>{t.status && t.status !== "New" ? t.status : ""}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

// The group chips' widths as drawn (px), so the loading row wraps like the real one.
const CHIP_WIDTHS = [40, 63, 101, 118, 66, 156, 69, 63, 146, 84, 112, 66, 58, 54, 99];

/** One drill row; the loading rows use it too. */
const ROW = "grid grid-cols-[20px_1fr_auto] sm:grid-cols-[20px_1fr_150px_110px_90px] items-center gap-3 px-4 py-2.5";

function StatusDot({ status }: { status: string }) {
  if (status === "Reliable") return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#1A7F37" strokeWidth="2.2" aria-label="Reliable"><path d="M5 12.5l4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" /></svg>;
  if (status === "Needs review") return <span className="w-2 h-2 rounded-full bg-accent mx-auto" aria-label="Needs review" />;
  if (status === "Practiced") return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#BF8700" strokeWidth="2" aria-label="Practiced"><circle cx="12" cy="12" r="7" /></svg>;
  return <span aria-hidden />;
}
