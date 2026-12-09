"use client";
import { FaArrowLeft } from "react-icons/fa";
import type { Problem } from "@/lib/api";
import { styleLeetCodeDescriptionHtml } from "@/lib/styleLeetCodeDescriptionHtml";
import { ProblemPicker } from "./ProblemPicker";
import EmptyIcon from "@/components/ui/EmptyIcon";
import type { SessionMode } from "@/hooks/useSessionDraft";

const MODE_CONFIG: Record<SessionMode, { label: string; listLabel: string; placeholder: string; tagsOf?: (p: Problem) => string[] }> = {
  neetcode_learning: {
    label: "NeetCode 150",
    listLabel: "NeetCode 150",
    placeholder: "Search NeetCode 150",
  },
  daily_recognition: {
    label: "Daily",
    listLabel: "LeetCode Practice",
    placeholder: "Search LeetCode Practice",
    tagsOf: (p) => p.fetched_tags ?? p.patterns ?? [],
  },
  sql_practice: {
    label: "SQL",
    listLabel: "SQL Practice",
    placeholder: "Search SQL Practice",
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
    <div className="rounded-lg border border-line bg-white p-4 h-full overflow-y-auto">
      {selected ? (
        <div className="flex items-center gap-2">
          <span className="text-[12px] text-ink-muted shrink-0" title="How sure are you that you can solve it, before starting?">Confidence</span>
          <div className="flex gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                onClick={() => onConfidenceChange(n)}
                className={`w-7 h-7 rounded-md border text-xs font-medium transition ${
                  confidence === n ? "bg-ink text-white border-ink" : "bg-white border-line-strong hover:bg-paper"
                }`}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div>
          <div className="inline-flex rounded-md border border-line-strong p-0.5">
            {(Object.keys(MODE_CONFIG) as SessionMode[]).map((m) => (
              <button
                key={m}
                onClick={() => onModeChange(m)}
                className={`rounded px-3 py-1 text-[13px] font-medium transition ${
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
      <div className="mt-3 flex items-start gap-2">
        <button onClick={onBack} aria-label="Pick another problem" title="Pick another problem" className="rounded-md p-2 hover:bg-paper shrink-0 text-ink-muted">
          <FaArrowLeft />
        </button>
        <div className="min-w-0 flex-1">
          <div className="text-[17px] font-bold truncate">{selected.title}</div>
          <div className="text-[12px] text-ink-muted truncate flex gap-2">
            <span>{selected.difficulty}</span>
            {(selected.patterns ?? selected.fetched_tags ?? []).length > 0 && <span>· {(selected.patterns ?? selected.fetched_tags ?? []).join(", ")}</span>}
            {selected.leetcode_url && <a href={selected.leetcode_url} target="_blank" rel="noreferrer" className="hover:text-accent">· LeetCode ↗</a>}
          </div>
        </div>
      </div>

      {selected.description_html ? (
        <div
          className="flex-1 mt-3 break-words prose-stone"
          dangerouslySetInnerHTML={{ __html: styleLeetCodeDescriptionHtml(selected.description_html) }}
        />
      ) : (
        <EmptyIcon kind="notes" label="No statement" className="flex-1 py-8" />
      )}
    </div>
  );
}
