"use client";
import { FaArrowLeft } from "react-icons/fa";
import type { Problem } from "@/lib/api";
import { styleLeetCodeDescriptionHtml } from "@/lib/styleLeetCodeDescriptionHtml";
import { ProblemPicker } from "./ProblemPicker";
import EmptyIcon from "@/components/ui/EmptyIcon";
import { Bone, BoneText, Loading } from "@/components/ui/Skeleton";
import { sourceLink } from "@/lib/sources";
import type { SessionMode } from "@/hooks/useSessionDraft";

/** One session tab: "All" or a group. Sources (LeetCode, DataLemur) are never tabs. */
export type SessionTab = { slug: SessionMode; name: string };

function tabConfig(tab: SessionTab): { listLabel: string; placeholder: string; tagsOf?: (p: Problem) => string[] } {
  // NeetCode 150 problems carry curated patterns; every other tab shows the source's own tags.
  const tagsOf = tab.slug === "neetcode-150" ? undefined : (p: Problem) => p.fetched_tags ?? p.patterns ?? [];
  return { listLabel: tab.name, placeholder: `Search ${tab.name}`, tagsOf };
}

interface Props {
  selected: Problem | null;
  /** The problem named by the URL or the draft is still loading. */
  selecting?: boolean;
  onBack: () => void;
  tabs: SessionTab[];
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
  selecting = false,
  onBack,
  tabs,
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
  const current = tabs.find((t) => t.slug === mode) ?? tabs[0];
  const cfg = tabConfig(current);

  return (
    <div className="rounded-lg border border-line bg-surface p-4 h-full overflow-y-auto">
      {selected || selecting ? (
        <div className="flex items-center gap-2">
          <span className="text-[12px] text-ink-muted shrink-0" title="How sure are you that you can solve it, before starting?">Confidence</span>
          <div className="flex gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                disabled={!selected}
                onClick={() => onConfidenceChange(n)}
                className={`w-7 h-7 rounded-md border text-xs font-medium transition ${
                  confidence === n ? "bg-ink text-on-ink border-ink" : "bg-surface border-line-strong hover:bg-paper"
                }`}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div>
          <div role="tablist" aria-label="Group" className="inline-flex max-w-full overflow-x-auto rounded-md border border-line-strong p-0.5">
            {tabs.map((t) => (
              <button
                key={t.slug}
                role="tab"
                aria-selected={current.slug === t.slug}
                onClick={() => onModeChange(t.slug)}
                className={`shrink-0 whitespace-nowrap rounded px-3 py-1 text-[13px] font-medium transition ${
                  current.slug === t.slug ? "bg-ink text-on-ink" : "text-ink-muted hover:text-ink"
                }`}
              >
                {t.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {selected ? (
        <ProblemStatement selected={selected} onBack={onBack} />
      ) : selecting ? (
        <ProblemStatementBones />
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

const STATEMENT_HEAD = "mt-3 flex items-start gap-2";

/** The statement while its problem loads: same header, bones for title and text. */
function ProblemStatementBones() {
  return (
    <Loading label="Loading the problem" className="flex flex-col h-full">
      <div className={STATEMENT_HEAD}>
        <span className="p-2 shrink-0"><Bone className="h-4 w-4 rounded" /></span>
        <div className="min-w-0 flex-1">
          <BoneText className="text-[17px] font-bold" w="55%" />
          <BoneText className="text-[12px]" w="40%" />
        </div>
      </div>
      <div className="mt-3 text-[14px] leading-relaxed">
        <BoneText w="95%" /><BoneText w="90%" /><BoneText w="62%" />
        <Bone className="mt-4 h-[120px] w-full rounded-md" />
        <div className="mt-4"><BoneText w="92%" /><BoneText w="70%" /></div>
      </div>
    </Loading>
  );
}

function ProblemStatement({ selected, onBack }: { selected: Problem; onBack: () => void }) {
  return (
    <div className="flex flex-col h-full">
      <div className={STATEMENT_HEAD}>
        <button onClick={onBack} aria-label="Pick another problem" title="Pick another problem" className="rounded-md p-2 hover:bg-paper shrink-0 text-ink-muted">
          <FaArrowLeft />
        </button>
        <div className="min-w-0 flex-1">
          <div className="text-[17px] font-bold truncate">{selected.title}</div>
          <div className="text-[12px] text-ink-muted truncate flex gap-2">
            <span>{selected.difficulty}</span>
            {(selected.patterns ?? selected.fetched_tags ?? []).length > 0 && <span>· {(selected.patterns ?? selected.fetched_tags ?? []).join(", ")}</span>}
            {sourceLink(selected) && (
              <a href={sourceLink(selected)!.url} target="_blank" rel="noreferrer" className="hover:text-accent">· {sourceLink(selected)!.name} ↗</a>
            )}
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

