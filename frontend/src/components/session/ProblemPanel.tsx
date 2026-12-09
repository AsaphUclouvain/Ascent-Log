"use client";
import { FaArrowLeft } from "react-icons/fa";
import type { Problem } from "@/lib/api";
import { styleLeetCodeDescriptionHtml } from "@/lib/styleLeetCodeDescriptionHtml";
import { ProblemPicker } from "./ProblemPicker";
import type { SessionMode } from "@/hooks/useSessionDraft";

const MODE_CONFIG: Record<SessionMode, { label: string; listLabel: string; placeholder: string; tagsOf?: (p: Problem) => string[] }> = {
  neetcode_learning: {
    label: "Neetcode Learning",
    listLabel: "NeetCode 150",
    placeholder: "Search NeetCode 150 by title or slug prefix…",
  },
  daily_recognition: {
    label: "Daily Recognition",
    listLabel: "LeetCode Practice",
    placeholder: "Search LeetCode Practice by title or slug prefix…",
    tagsOf: (p) => p.fetched_tags ?? p.patterns ?? [],
  },
  sql_practice: {
    label: "SQL Practice",
    listLabel: "SQL Practice",
    placeholder: "Search SQL Practice by title or slug prefix…",
    tagsOf: (p) => p.fetched_tags ?? p.patterns ?? [],
  },
};

interface Props {
  selected: Problem | null;
  onBack: () => void;
  mode: SessionMode;
  onModeChange: (m: SessionMode) => void;
  confidence: number;
  onConfidenceChange: (n: number) => void;
  query: string;
  onQueryChange: (q: string) => void;
  isFiltered: boolean;
  problems: Problem[];
  loading: boolean;
  loadingMore: boolean;
  hasNextPage: boolean;
  onFetchNextPage: () => void;
  onSelect: (p: Problem) => void;
}

export function ProblemPanel({
  selected,
  onBack,
  mode,
  onModeChange,
  confidence,
  onConfidenceChange,
  query,
  onQueryChange,
  isFiltered,
  problems,
  loading,
  loadingMore,
  hasNextPage,
  onFetchNextPage,
  onSelect,
}: Props) {
  const cfg = MODE_CONFIG[mode];

  return (
    <div className="rounded-[14px] border border-line bg-white p-5 h-full overflow-y-auto animate-fade-in-up stagger-2 hover-lift">
      <label className="mono text-[11px] tracking-widest uppercase text-ink-muted">
        {selected ? "Problem statement" : "Problem & mode"}
      </label>

      {selected ? (
        <div>
          <label className="mono text-[10px] tracking-widest uppercase text-ink-muted">Confidence (1–5)</label>
          <div className="mt-1 flex gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                onClick={() => onConfidenceChange(n)}
                className={`flex-1 h-7 rounded-full border text-xs font-medium transition ${
                  confidence === n ? "bg-ink text-white border-ink" : "bg-paper border-line hover:bg-white"
                }`}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div>
          <label className="mono text-[10px] tracking-widest uppercase text-ink-muted">Mode</label>
          <div className="mt-1 flex rounded-full border border-line p-0.5 bg-paper">
            {(Object.keys(MODE_CONFIG) as SessionMode[]).map((m) => (
              <button
                key={m}
                onClick={() => onModeChange(m)}
                className={`flex-1 rounded-full px-2 py-1 text-[11px] font-medium capitalize transition ${
                  mode === m ? "bg-ink text-white" : "text-ink-muted hover:text-ink"
                }`}
              >
                {MODE_CONFIG[m].label}
              </button>
            ))}
          </div>
        </div>
      )}

      {selected ? (
        <ProblemStatement selected={selected} onBack={onBack} />
      ) : (
        <ProblemPicker
          listLabel={cfg.listLabel}
          placeholder={cfg.placeholder}
          query={query}
          onQueryChange={onQueryChange}
          problems={problems}
          loading={loading}
          loadingMore={loadingMore}
          hasNextPage={hasNextPage}
          onFetchNextPage={onFetchNextPage}
          onSelect={onSelect}
          tagsOf={cfg.tagsOf}
          isFiltered={isFiltered}
        />
      )}
    </div>
  );
}

function ProblemStatement({ selected, onBack }: { selected: Problem; onBack: () => void }) {
  return (
    <div className="flex flex-col h-full">
      <div className="mt-4 flex items-start justify-start gap-3 rounded-xl bg-paper p-2">
        <button onClick={onBack} className="mono text-xs rounded-full m-2 p-2 hover:bg-white shrink-0">
          <FaArrowLeft />
        </button>
        <div className="min-w-0">
          <div className="text-[15px] font-medium truncate">{selected.title}</div>
          <div className="mono text-[11px] text-ink-muted truncate">
            {selected.difficulty} • {(selected.patterns ?? selected.fetched_tags ?? []).join(", ") || "—"}
          </div>
        </div>
      </div>

      <p className="text-right">
        <a href={selected.leetcode_url} target="_blank" className="mono text-[11px] underline decoration-dotted text-ink-muted hover:text-ink">
          Open on LeetCode ↗
        </a>
      </p>

      {selected.description_html ? (
        <div
          className="flex-1 mt-2 bg-paper border border-line rounded-xl p-4 break-words prose-stone"
          dangerouslySetInnerHTML={{ __html: styleLeetCodeDescriptionHtml(selected.description_html) }}
        />
      ) : (
        <div className="flex flex-1 justify-center items-center mt-2 rounded-xl border border-dashed border-line bg-paper p-4">
          <div className="text-sm text-ink-muted">No cached statement yet.</div>
        </div>
      )}
    </div>
  );
}
