"use client";
import { useCallback, useRef } from "react";
import type { Problem } from "@/lib/api";
import { SkeletonBox } from "@/components/ui/Skeleton";
import EmptyIcon from "@/components/ui/EmptyIcon";

const DIFF_COLOR: Record<string, string> = { Easy: "text-[#1A7F37]", Medium: "text-[#BF8700]", Hard: "text-[#CF222E]" };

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
  /** True once the debounced search prefix actually differs from "show everything". */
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
        className="mt-3 w-full rounded-md border border-line-strong bg-white px-3 py-2 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
      />
      {loading ? (
        <div className="mt-3 space-y-2">
          {[...Array(4)].map((_, i) => (
            <SkeletonBox key={i} className="h-9" />
          ))}
        </div>
      ) : (
        <div className="mt-2 -mx-1">
          {problems.map((p) => (
            <button
              key={p.id}
              onClick={() => onSelect(p)}
              className="w-full min-w-0 text-left flex items-center gap-3 rounded-md px-2 py-2 hover:bg-paper transition"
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
        <div className="mt-2">
          <SkeletonBox className="h-8" />
        </div>
      )}
    </>
  );
}
