"use client";
import { useCallback, useRef } from "react";
import type { Problem } from "@/lib/api";
import { SkeletonBox } from "@/components/ui/Skeleton";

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
  listLabel,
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
  isFiltered = false,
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
        className="mt-4 w-full rounded-xl border border-line bg-paper px-3 py-2.5 text-sm outline-none focus:border-ink focus:bg-white"
      />
      {loading ? (
        <div className="mt-3 space-y-2">
          {[...Array(4)].map((_, i) => (
            <SkeletonBox key={i} className="h-[68px]" />
          ))}
        </div>
      ) : (
        <div className="mt-3 grid sm:grid-cols-2 gap-2 h-full pr-1">
          {problems.map((p) => (
            <button
              key={p.id}
              onClick={() => onSelect(p)}
              className="min-w-0 text-left rounded-xl min-h-[90px] max-h-[120px] border border-line bg-paper hover:bg-white hover:border-line-strong p-3 transition"
            >
              <div className="text-sm font-medium leading-tight break-words">{p.title}</div>
              <div className="mono text-[11px] text-ink-muted mt-1 break-words">
                {p.difficulty} • {tagsOf(p).join(", ") || "—"}
              </div>
            </button>
          ))}
          {problems.length === 0 && <div className="mono text-xs text-ink-muted py-4">No matches{listLabel ? ` in ${listLabel}` : ""}.</div>}
          <div ref={sentinelRef} className="col-span-full h-4" />
        </div>
      )}
      {loadingMore && (
        <div className="mt-2">
          <SkeletonBox className="h-8" />
        </div>
      )}
      <div className="mono text-[11px] text-ink-muted mt-2">
        {problems.length} loaded in {listLabel}
        {isFiltered ? " matching prefix" : ""}
        {!hasNextPage && problems.length > 0 ? " • all loaded" : ""}
      </div>
    </>
  );
}
