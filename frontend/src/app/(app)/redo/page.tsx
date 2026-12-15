"use client";
import { useMemo, useState } from "react";
import { useRedoQueue, useCompleteRedo, useSnoozeRedo } from "@/lib/queries";
import ApiErrorBanner from "@/components/ui/ApiErrorBanner";
import { BoneText } from "@/components/ui/Skeleton";
import { QueueHeader } from "@/components/redo/QueueHeader";
import { GroupSelect } from "@/components/groups/GroupSelect";
import { StatusTabs } from "@/components/redo/StatusTabs";
import { SnoozeDrawer } from "@/components/redo/SnoozeDrawer";
import { QueueSection } from "@/components/redo/QueueSection";
import { QueueCard, QueueCardBones } from "@/components/redo/QueueCard";
import { EmptyState } from "@/components/redo/EmptyState";
import { AllClearState } from "@/components/redo/AllClearState";
import { useRedoBuckets } from "@/hooks/useRedoBuckets";
import { capDaysForTier } from "@/lib/redo/rules";
import type { GroupFilter, RedoItem, SnoozeDraft, StatusTab } from "@/lib/redo/types";

/** The sections each tab shows while the queue loads, and how many rows to draw in each. */
const LOADING_SECTIONS: Record<StatusTab, [string, number][]> = {
  all: [["Due", 4], ["Upcoming", 4]],
  ready: [["Due", 6]],
  upcoming: [["Upcoming", 6]],
  snoozed: [["Snoozed", 4]],
  completed: [["Completed", 6]],
};

export default function RedoQueue() {
  const [groupFilter, setGroupFilter] = useState<GroupFilter>("all");
  const [activeTab, setActiveTab] = useState<StatusTab>("all");
  const [snoozeDraft, setSnoozeDraft] = useState<SnoozeDraft | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const groupParam = groupFilter === "all" ? undefined : groupFilter;

  // Active queue (excludes completed/superseded) — primary source for ready/upcoming/snoozed.
  const { data: activeData, isLoading: loadingActive, error: errActive, refetch: refetchActive } = useRedoQueue(undefined, groupParam, {
    include_completed: false,
  });
  // Completed is fetched separately (only really needed for the completed tab/count) and kept lightweight.
  const { data: completedData, isLoading: loadingCompleted, refetch: refetchCompleted } = useRedoQueue(undefined, groupParam, {
    include_completed: true,
  });

  // api.RedoItem has optional enrichment fields; the redo components require
  // them, so apply boundary defaults (backend always enriches these).
  const toRedoItem = (r: {
    id: number; attempt_id: number; due_date: string; completed_at?: string | null;
    tier_at_creation?: number; status?: string | null; snoozed_count?: number | null;
    reason?: string | null; problem_id?: number; problem_title?: string;
    difficulty?: string; patterns?: string[];
    mastery_weight?: number | null;
    snoozes_left?: number | null;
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
    mastery_weight: r.mastery_weight,
    snoozes_left: r.snoozes_left,
  });
  const active = useMemo<RedoItem[]>(() => (activeData ?? []).map(toRedoItem), [activeData]);
  const allWithCompleted = useMemo<RedoItem[]>(() => (completedData ?? []).map(toRedoItem), [completedData]);
  const { ready, upcoming, snoozed, completed, counts } = useRedoBuckets(active, allWithCompleted);

  const completeMut = useCompleteRedo();
  const snoozeMut = useSnoozeRedo();

  const errorMsg = (errActive as any)?.message || actionError;
  const isLoading = loadingActive || (activeTab === "completed" && loadingCompleted);
  const showSection = (tab: Exclude<StatusTab, "all">) => {
    if (activeTab === tab) return true;
    if (activeTab !== "all") return false;
    const n = { ready: ready.length, upcoming: upcoming.length, snoozed: snoozed.length, completed: completed.length }[tab];
    return tab === "ready" ? active.length > 0 : n > 0;
  };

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
      setActionError("Add a short reason.");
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
    <div className="space-y-4 max-w-[960px]">
      <div className="flex items-center gap-3">
        <QueueHeader />
        <div className="flex-1" />
        <GroupSelect value={groupFilter} onChange={setGroupFilter} />
      </div>
      <StatusTabs
        active={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: "all", label: "All", count: counts.totalActive },
          { id: "ready", label: "Due", count: counts.ready },
          { id: "upcoming", label: "Upcoming", count: counts.upcoming },
          { id: "snoozed", label: "Snoozed", count: counts.snoozed },
          { id: "completed", label: "Completed", count: counts.completed },
        ]}
      />

      {isLoading ? (
        <div className="space-y-4">
          {LOADING_SECTIONS[activeTab].map(([title, rows]) => (
            <QueueSection key={title} title={title} countLabel={<BoneText className="w-4" />}>
              <QueueCardBones count={rows} />
            </QueueSection>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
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
              title="Due"
              countLabel={`${ready.length}`}
            >
              {ready.length === 0 ? (
                <EmptyState label="Nothing due" />
              ) : (
                <div>
                  {ready.map((r, idx) => (
                    <QueueCard key={r.id} item={r} index={idx} tone="ready" onComplete={handleComplete} onSnooze={() => openSnooze(r.id, r.tier_at_creation)} />
                  ))}
                </div>
              )}
            </QueueSection>
          )}

          {showSection("upcoming") && (
            <QueueSection title="Upcoming" countLabel={`${upcoming.length}`}>
              {upcoming.length === 0 ? (
                <EmptyState kind="list" />
              ) : (
                <div>
                  {upcoming.map((r, idx) => (
                    <QueueCard key={r.id} item={r} index={idx} tone="upcoming" onComplete={handleComplete} onSnooze={() => openSnooze(r.id, r.tier_at_creation)} />
                  ))}
                </div>
              )}
            </QueueSection>
          )}

          {showSection("snoozed") && (
            <QueueSection
              title="Snoozed"
              countLabel={`${snoozed.length}`}
            >
              {snoozed.length === 0 ? (
                <EmptyState kind="list" />
              ) : (
                <div>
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
              title="Completed"
              countLabel={`${completed.length}`}
            >
              {completed.length === 0 ? (
                <EmptyState kind="attempts" />
              ) : (
                <div>
                  {/* The All tab previews five and links to the full list; the Completed tab shows every one (the page scrolls). */}
                  {(activeTab === "completed" ? completed : completed.slice(0, 5)).map((r, idx) => (
                    <QueueCard key={r.id} item={r} index={idx} tone="completed" onComplete={() => {}} onSnooze={() => {}} isCompleted />
                  ))}
                  {activeTab === "all" && completed.length > 5 && (
                    <button onClick={() => setActiveTab("completed")} className="w-full py-2 text-[13px] text-ink-muted hover:text-accent">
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

    </div>
  );
}