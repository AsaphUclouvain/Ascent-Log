"use client";
import { useCallback, useRef } from "react";
import type { Problem } from "@/lib/api";
import { BoneText, Loading, boneWidth } from "@/components/ui/Skeleton";
import EmptyIcon from "@/components/ui/EmptyIcon";
import { DIFF_COLOR } from "@/lib/difficulty";


interface Props {
  listLabel: string;
  placeholder: string;
  query: string;
  onQueryChange: (q: string) => void;
  problems: Problem[];
  loading: boolean;
  loadingMore: boolean;
  hasNextPage: boolean;
  onFetchNextPage: () => void;
  onSelect: (p: Problem) => void;
  /** Some lists surface fetched_tags before patterns; others only have patterns. */
  tagsOf?: (p: Problem) => string[];
  /** True once the debounced search query actually differs from "show everything". */
  isFiltered?: boolean;
}

export function ProblemPicker({
  listLabel: _listLabel,
  placeholder,
  query,
  onQueryChange,
  problems,
  loading,
  loadingMore,
  hasNextPage,
  onFetchNextPage,
  onSelect,
  tagsOf = (p) => p.patterns ?? [],
}: Props) {
  const observerRef = useRef<IntersectionObserver | null>(null);
  const sentinelRef = useCallback(
    (node: HTMLDivElement | null) => {
      observerRef.current?.disconnect();
      if (!node) return;
      observerRef.current = new IntersectionObserver(
        (entries) => {
          if (entries[0].isIntersecting && hasNextPage && !loadingMore) onFetchNextPage();
        },
        { rootMargin: "240px" }
      );
      observerRef.current.observe(node);
    },
    [hasNextPage, loadingMore, onFetchNextPage]
  );

  return (
    <>
      <input
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        placeholder={placeholder}
        aria-label="Search problems"
        className="mt-3 w-full rounded-md border border-line-strong bg-surface px-3 py-2 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
      />
      {loading ? (
        <Loading label="Loading problems" className="mt-2 -mx-1">
          {Array.from({ length: 8 }, (_, i) => <PickerRowBones key={i} i={i} />)}
        </Loading>
      ) : (
        <div className="mt-2 -mx-1">
          {problems.map((p) => (
            <button
              key={p.id}
              onClick={() => onSelect(p)}
              className={`${ROW} text-left hover:bg-paper transition`}
            >
              <span className="flex-1 min-w-0 text-[14px] font-medium truncate">{p.title}</span>
              <span className="hidden md:block max-w-[40%] truncate text-[12px] text-ink-muted">{tagsOf(p)[0] || ""}</span>
              <span className={`w-14 text-right text-[12px] ${DIFF_COLOR[p.difficulty ?? ""] || "text-ink-muted"}`}>{p.difficulty}</span>
            </button>
          ))}
          {problems.length === 0 && <EmptyIcon kind="search" label="No matches" />}
          <div ref={sentinelRef} className="h-4" />
        </div>
      )}
      {loadingMore && (
        <Loading label="Loading more problems" className="-mx-1">
          {[0, 1].map((i) => <PickerRowBones key={i} i={i} />)}
        </Loading>
      )}
    </>
  );
}

/** One picker row; the loading rows below use it too. */
const ROW = "w-full min-w-0 flex items-center gap-3 rounded-md px-2 py-2";

function PickerRowBones({ i }: { i: number }) {
  return (
    <div className={ROW}>
      <BoneText className="flex-1 text-[14px] font-medium" w={boneWidth(i, 35, 35)} />
      <BoneText className="hidden md:block w-24 text-[12px]" />
      <BoneText className="w-14 text-[12px]" w="70%" />
    </div>
  );
}
