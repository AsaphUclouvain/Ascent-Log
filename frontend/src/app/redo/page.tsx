"use client";
import { useMemo, useState } from "react";
import { useRedoQueue, useCompleteRedo, useSnoozeRedo } from "@/lib/queries";
import ApiErrorBanner from "@/components/ui/ApiErrorBanner";
import { SkeletonBox, SkeletonList } from "@/components/ui/Skeleton";
import { QueueHeader } from "@/components/redo/QueueHeader";
import { ListFilterBar } from "@/components/redo/ListFilterBar";
import { StatusTabs } from "@/components/redo/StatusTabs";
import { SnoozeDrawer } from "@/components/redo/SnoozeDrawer";
import { QueueSection } from "@/components/redo/QueueSection";
import { QueueCard } from "@/components/redo/QueueCard";
import { EmptyState } from "@/components/redo/EmptyState";
import { AllClearState, SchedulingPrincipleNote } from "@/components/redo/AllClearState";
import { useRedoBuckets } from "@/hooks/useRedoBuckets";
import { capDaysForTier } from "@/lib/redo/rules";
import type { ListFilter, RedoItem, SnoozeDraft, StatusTab } from "@/lib/redo/types";

export default function RedoQueue() {
  const [listFilter, setListFilter] = useState<ListFilter>("all");
  const [activeTab, setActiveTab] = useState<StatusTab>("all");
  const [snoozeDraft, setSnoozeDraft] = useState<SnoozeDraft | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const listParam = listFilter === "all" ? undefined : listFilter;

  // Active queue (excludes completed/superseded) — primary source for ready/upcoming/snoozed.
  const { data: activeData, isLoading: loadingActive, error: errActive, refetch: refetchActive } = useRedoQueue(undefined, listParam, {
    include_completed: false,
  });
  // Completed is fetched separately (only really needed for the completed tab/count) and kept lightweight.
  const { data: completedData, isLoading: loadingCompleted, refetch: refetchCompleted } = useRedoQueue(undefined, listParam, {
    include_completed: true,
  });

  // api.RedoItem has optional enrichment fields; the redo components require
  // them, so apply boundary defaults (backend always enriches these).
  const toRedoItem = (r: {
    id: number; attempt_id: number; due_date: string; completed_at?: string | null;
    tier_at_creation?: number; status?: string | null; snoozed_count?: number | null;
    reason?: string | null; problem_id?: number; problem_title?: string;
    difficulty?: string; patterns?: string[];
  }): RedoItem => ({
    id: r.id,
    attempt_id: r.attempt_id,
    due_date: r.due_date,
    completed_at: r.completed_at,
    tier_at_creation: r.tier_at_creation,
    status: r.status ?? undefined,
    snoozed_count: r.snoozed_count ?? undefined,
    reason: r.reason ?? undefined,
    problem_id: r.problem_id ?? 0,
    problem_title: r.problem_title ?? "",
    difficulty: r.difficulty ?? "",
    patterns: r.patterns,
  });
  const active = useMemo<RedoItem[]>(() => (activeData ?? []).map(toRedoItem), [activeData]);
  const allWithCompleted = useMemo<RedoItem[]>(() => (completedData ?? []).map(toRedoItem), [completedData]);
  const { ready, upcoming, snoozed, completed, counts } = useRedoBuckets(active, allWithCompleted);

  const completeMut = useCompleteRedo();
  const snoozeMut = useSnoozeRedo();

  const errorMsg = (errActive as any)?.message || actionError;
  const isLoading = loadingActive || (activeTab === "completed" && loadingCompleted);
  const showSection = (tab: Exclude<StatusTab, "all">) => activeTab === "all" || activeTab === tab;

  const handleComplete = (id: number) => {
    completeMut.mutate(id, { onError: (e: any) => setActionError(e.message || String(e)) });
  };

  const openSnooze = (id: number, tier?: number) => {
    setSnoozeDraft({ id, days: Math.min(1, capDaysForTier(tier ?? 0)), reason: "" });
  };

  const submitSnooze = () => {
    if (!snoozeDraft) return;
    const { id, days, reason } = snoozeDraft;
    if (!reason.trim()) {
      setActionError("Add a short reason — snoozing is intentional, not arbitrary.");
      return;
    }
    snoozeMut.mutate(
      { id, days, reason: reason.trim() },
      { onSuccess: () => setSnoozeDraft(null), onError: (e: any) => setActionError(e.message || String(e)) }
    );
  };

  if (errorMsg) {
    return (
      <div className="space-y-4 max-w-[860px]">
        <ApiErrorBanner
          error={errorMsg}
          onRetry={() => {
            setActionError(null);
            refetchActive();
            refetchCompleted();
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-[860px]">
      <QueueHeader />
      <ListFilterBar value={listFilter} onChange={setListFilter} />
      <StatusTabs
        active={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: "all", label: "All active", count: counts.totalActive },
          { id: "ready", label: "Ready", count: counts.ready },
          { id: "upcoming", label: "Upcoming", count: counts.upcoming },
          { id: "snoozed", label: "Snoozed", count: counts.snoozed },
          { id: "completed", label: "Completed", count: counts.completed },
        ]}
      />

      {isLoading ? (
        <div className="space-y-3">
          <SkeletonBox className="h-6 w-32" />
          <SkeletonList rows={3} />
          <SkeletonList rows={2} />
        </div>
      ) : (
        <div className="space-y-8">
          {snoozeDraft && (
            <SnoozeDrawer
              draft={snoozeDraft}
              onChange={setSnoozeDraft}
              onCancel={() => setSnoozeDraft(null)}
              onSubmit={submitSnooze}
              submitting={snoozeMut.isPending}
              error={actionError}
            />
          )}

          {showSection("ready") && (
            <QueueSection
              title="Ready — due today or earlier"
              hint={<span className="mono text-[11px] text-ink-muted">gentle nudge, highest tier first</span>}
              countLabel={`${ready.length} ready`}
              className="animate-fade-in-up stagger-2"
            >
              {ready.length === 0 ? (
                <EmptyState className="bg-paper py-8 text-sm">Nothing due right now. Upcoming and snoozed are waiting quietly.</EmptyState>
              ) : (
                <div className="space-y-2">
                  {ready.map((r, idx) => (
                    <QueueCard key={r.id} item={r} index={idx} tone="ready" onComplete={handleComplete} onSnooze={() => openSnooze(r.id, r.tier_at_creation)} />
                  ))}
                </div>
              )}
            </QueueSection>
          )}

          {showSection("upcoming") && (
            <QueueSection title="Coming up — keep in periphery" countLabel={`${upcoming.length} upcoming`} className="animate-fade-in-up stagger-3">
              {upcoming.length === 0 ? (
                <EmptyState className="bg-white py-6 text-xs">No future items. New attempts will schedule here.</EmptyState>
              ) : (
                <div className="space-y-2">
                  {upcoming.map((r, idx) => (
                    <QueueCard key={r.id} item={r} index={idx} tone="upcoming" onComplete={handleComplete} onSnooze={() => openSnooze(r.id, r.tier_at_creation)} />
                  ))}
                </div>
              )}
            </QueueSection>
          )}

          {showSection("snoozed") && (
            <QueueSection
              title="Snoozed — intentional pause"
              hint={<span className="mono text-[11px] text-ink-muted hidden sm:inline">counts toward audit, due date shifted forward</span>}
              countLabel={`${snoozed.length} snoozed`}
            >
              {snoozed.length === 0 ? (
                <EmptyState className="bg-paper py-6 text-xs">No snoozed items. When you snooze, the reason stays visible here.</EmptyState>
              ) : (
                <div className="space-y-2">
                  {snoozed.map((r, idx) => (
                    <QueueCard
                      key={r.id}
                      item={r}
                      index={idx}
                      tone="snoozed"
                      onComplete={handleComplete}
                      onSnooze={() => openSnooze(r.id, r.tier_at_creation)}
                      showSnoozedMeta
                    />
                  ))}
                </div>
              )}
            </QueueSection>
          )}

          {showSection("completed") && (
            <QueueSection
              title="Completed — quiet history"
              hint={<span className="mono text-[11px] text-ink-muted hidden sm:inline">excluded by default, shown for auditability</span>}
              countLabel={`${completed.length} completed`}
            >
              {completed.length === 0 ? (
                <EmptyState className="bg-white py-6 text-xs">
                  No completed revisits yet. Marking Done keeps history without polluting the active queue.
                  <div className="mt-2 mono text-[11px] text-ink-muted">Use &ldquo;All active&rdquo; to stay in the calm active view.</div>
                </EmptyState>
              ) : (
                <div className="space-y-2 opacity-95">
                  {completed.slice(0, activeTab === "completed" ? 50 : 5).map((r, idx) => (
                    <QueueCard key={r.id} item={r} index={idx} tone="completed" onComplete={() => {}} onSnooze={() => {}} isCompleted />
                  ))}
                  {activeTab === "all" && completed.length > 5 && (
                    <button onClick={() => setActiveTab("completed")} className="mono text-xs text-ink-muted underline decoration-dotted hover:text-ink">
                      Show all {completed.length} completed →
                    </button>
                  )}
                </div>
              )}
            </QueueSection>
          )}

          {active.length === 0 && completed.length === 0 && !loadingActive && <AllClearState />}
        </div>
      )}

      <SchedulingPrincipleNote />
    </div>
  );
}