"use client";
import { Suspense, useMemo, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import type { Problem } from "@/lib/api";
import { useInfiniteProblems, useCreateAttempt } from "@/lib/queries";
import ApiErrorBanner from "@/components/ui/ApiErrorBanner";
import TabbedMarkdownEditor from "@/components/problems/TabbedMarkdownEditor";
import { ResizablePanelGroup, ResizablePanel } from "@/components/resizable";
import { TimerBar } from "@/components/session/TimerBar";
import { ProblemPanel } from "@/components/session/ProblemPanel";
import { ThinkingScratchpad } from "@/components/session/ThinkingScratchpad";
import { TierOutcomePanel } from "@/components/session/TierOutcomePanel";
import { DraftBar } from "@/components/session/DraftBar";
import { DoneScreen } from "@/components/session/DoneScreen";
import { useSessionDraft } from "@/hooks/useSessionDraft";
import { useMarkdownImages } from "@/hooks/useMarkdownImages";
import { useSessionTimer } from "@/hooks/useSessionTimer";
import { useProblemSelection } from "@/hooks/useProblemSelection";
import { useScrollRestoration } from "@/hooks/useScrollRestoration";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { clearAllScrollKeys, saveScrollFor } from "@/lib/sessionKeys";
import SessionLoading from "@/components/session/SessionLoading";

export default function Session() {
  // useSearchParams() requires a Suspense boundary for static prerendering.
  return (
    <Suspense fallback={<SessionLoading />}>
      <SessionInner />
    </Suspense>
  );
}

function SessionInner() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const { draft, patch, hydrated: draftHydrated, clearDraft } = useSessionDraft();
  const markdownImages = useMarkdownImages();
  const [done, setDone] = useState<any>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const problemsList = {
    neetcode_learning: "neetcode-150",
    daily_recognition: "leetcode-practice",
    sql_practice: "sql-practice",
  }[draft.mode];
  const searchPrefix = useDebouncedValue(draft.query.trim(), 250);

  const {
    data: problemsData,
    isLoading: problemsLoading,
    isFetchingNextPage: problemsLoadingMore,
    hasNextPage,
    fetchNextPage,
    error: problemsError,
    refetch: refetchProblems,
  } = useInfiniteProblems({ search: searchPrefix, list: problemsList });
  const problems = useMemo(() => problemsData?.pages.flatMap((page: Problem[]) => page) ?? [], [problemsData]);
  const createAttemptMut = useCreateAttempt();

  const { selected, hydrated: selectionHydrated, selectProblem, clearSelection } = useProblemSelection({
    problems,
    draftHydrated,
    draftSelectedId: draft.selectedId,
    onSelectedChange: (id) => patch({ selectedId: id }),
    searchParams,
    router,
    onBeforeSwitch: saveScrollFor,
    suspended: !!done,
  });
  const ready = draftHydrated && selectionHydrated;

  useScrollRestoration(selected?.id ?? null, ready, !!done);
  useSessionTimer(draft.phase, (field) => patch((d) => ({ [field]: d[field] + 1 })));

  const isDesktop = useMediaQuery("(min-width: 1024px)", true);

  const intakeGateOk = Boolean(
    draft.intakeInput.trim() && draft.intakeOutput.trim() && draft.intakeConstraints.trim() && draft.intakeExamples.trim()
  );

  const resetDraftAndScroll = () => {
    clearDraft();
    clearAllScrollKeys();
    void markdownImages.clear();
  };

  const addThought = (note: string) => {
    patch((d) => ({ thinkingLog: [...d.thinkingLog, { timestamp: new Date().toISOString(), note }] }));
  };

  const handleMarkWrong = () => {
    patch((d) => {
      if (d.debugCount >= 2) return { showDebugPrompt: true, tier: 4 };
      const nextCount = d.debugCount + 1;
      return { debugCount: nextCount, showDebugPrompt: nextCount >= 2 ? true : d.showDebugPrompt };
    });
  };

  const submit = async () => {
    if (!selected) return;
    setSubmitting(true);
    try {
      const notes = await markdownImages.uploadReferenced({
        intakeInput: draft.intakeInput,
        intakeOutput: draft.intakeOutput,
        intakeConstraints: draft.intakeConstraints,
        intakeExamples: draft.intakeExamples,
        brute: draft.brute,
        optimized: draft.optimized,
        code: draft.code,
      });
      const payload = {
        problem_id: selected.id,
        mode: draft.mode,
        intake_seconds: draft.intakeSec,
        solve_seconds: draft.solveSec,
        tier_reached: draft.tier,
        debug_attempts_count: draft.debugCount,
        outcome: draft.outcome,
        brute_force_notes: notes.brute,
        optimized_approach_notes: notes.optimized,
        thinking_log: draft.thinkingLog,
        confidence_before: draft.confidence,
        code_submission: notes.code,
      };
      const r = await createAttemptMut.mutateAsync(payload);
      setDone(r);
      setSubmitError(null);
      resetDraftAndScroll();
      window.scrollTo({ top: 0, behavior: "auto" });
    } catch (e: any) {
      setSubmitError(e.message || String(e));
    } finally {
      setSubmitting(false);
    }
  };

  const logAnother = () => {
    setDone(null);
    resetDraftAndScroll();
    clearSelection();
    window.scrollTo({ top: 0, behavior: "auto" });
  };

  if (done) {
    return <DoneScreen result={done} onLogAnother={logAnother} />;
  }

  return (
    <div className="space-y-6">
      {problemsError && <ApiErrorBanner error={(problemsError as any)?.message ?? null} onRetry={() => refetchProblems()} />}
      {submitError && <ApiErrorBanner error={submitError} onRetry={() => setSubmitError(null)} />}

      {ready && (
        <DraftBar
          selected={selected}
          onDiscard={() => {
            resetDraftAndScroll();
          }}
        />
      )}

      {/*
        A resizable split needs a real height to divide up — this is the one
        place a fixed height replaces the old page's per-card min/max-height
        guesswork (520px here, 720px there, 260px over there). Panels below
        keep their own overflow-y-auto, so content that outgrows its slot
        scrolls instead of being clipped.
      */}
      <ResizablePanelGroup direction={isDesktop ? "horizontal" : "vertical"} persistId="session.columns" className="h-[1000px]">
        {/* ============================= LEFT COLUMN ============================= */}
        <ResizablePanel id="left" defaultSize={50} minSize={320}>
          <div className="flex h-full min-h-0 flex-col gap-1">
            <TimerBar
              phase={draft.phase}
              intakeSec={draft.intakeSec}
              solveSec={draft.solveSec}
              intakeGateOk={intakeGateOk}
              canStart={!!selected}
              outcome={draft.outcome}
              onStart={() => {
                if (!selected) return;
                patch({ phase: "intake", intakeSec: 0, solveSec: 0 });
              }}
              onSolve={() => intakeGateOk && patch({ phase: "solve" })}
              onPause={() => patch({ phase: "idle" })}
              onReset={() => patch({ phase: "idle" })}
              onMarkUnresolved={() => patch({ outcome: "unresolved" })}
            />

            <ResizablePanelGroup direction="vertical" persistId="session.left" className="flex-1">
              <ResizablePanel id="problem" defaultSize={60} minSize={280}>
                <ProblemPanel
                  selected={selected}
                  onBack={clearSelection}
                  mode={draft.mode}
                  onModeChange={(mode) => patch({ mode })}
                  confidence={draft.confidence}
                  onConfidenceChange={(confidence) => patch({ confidence })}
                  query={draft.query}
                  onQueryChange={(query) => patch({ query })}
                  isFiltered={Boolean(searchPrefix)}
                  problems={problems}
                  loading={problemsLoading}
                  loadingMore={problemsLoadingMore}
                  hasNextPage={Boolean(hasNextPage)}
                  onFetchNextPage={() => fetchNextPage()}
                  onSelect={selectProblem}
                />
              </ResizablePanel>
              <ResizablePanel id="approach" defaultSize={40} minSize={220}>
                <TabbedMarkdownEditor
                  warn={!intakeGateOk && draft.phase === "intake"}
                  defaultTabId="input"
                  showPreview={true}
                  imageController={markdownImages}
                  tabs={[
                    { id: "brute force notes", label: "brute_force_notes.md", value: draft.brute, onChange: (v: string) => patch({ brute: v }), placeholder: "Your first naive idea — even if you didn't code it…" },
                    { id: "optimized notes", label: "optimized_notes.md", value: draft.optimized, onChange: (v: string) => patch({ optimized: v }), placeholder: "Key insight that unlocks optimal…" },
                    {
                      id: "final code",
                      label: draft.mode === "sql_practice" ? "query.sql" : "final_code.md",
                      value: draft.code,
                      onChange: (v: string) => patch({ code: v }),
                      placeholder: draft.mode === "sql_practice"
                        ? "Write your SQL query or last attempt…"
                        : "Paste working code or last attempt… ",
                      code: true,
                    },
                  ]}
                />
              </ResizablePanel>
            </ResizablePanelGroup>
          </div>
        </ResizablePanel>

        {/* ============================= RIGHT COLUMN ============================= */}
        <ResizablePanel id="right" defaultSize={50} minSize={320}>
          <ResizablePanelGroup direction="vertical" persistId="session.right" className="h-full">
            <ResizablePanel id="intake" defaultSize={38} minSize={200}>
              <TabbedMarkdownEditor
                warn={!intakeGateOk && draft.phase === "intake"}
                defaultTabId="input"
                showPreview={true}
                imageController={markdownImages}
                tabs={[
                  { id: "input", label: "input.md", value: draft.intakeInput, onChange: (v: string) => patch({ intakeInput: v }), placeholder: "What does the function receive? Types, ranges, edge shapes… " },
                  { id: "output", label: "output.md", value: draft.intakeOutput, onChange: (v: string) => patch({ intakeOutput: v }), placeholder: "What must be returned? Exact format… " },
                  { id: "constraints", label: "constraints.md", value: draft.intakeConstraints, onChange: (v: string) => patch({ intakeConstraints: v }), placeholder: "n ≤ ?, time/space limits, forbidden ops…" },
                  { id: "examples", label: "examples.md", value: draft.intakeExamples, onChange: (v: string) => patch({ intakeExamples: v }), placeholder: "Copy 1–2 examples, including edge cases you spot…" },
                ]}
              />
            </ResizablePanel>
            <ResizablePanel id="scratchpad" defaultSize={31} minSize={180}>
              <ThinkingScratchpad thinkingLog={draft.thinkingLog} onAdd={addThought} />
            </ResizablePanel>
            <ResizablePanel id="tier" defaultSize={31} minSize={220}>
              <TierOutcomePanel
                tier={draft.tier}
                onTierChange={(tier) => patch({ tier })}
                outcome={draft.outcome}
                onOutcomeChange={(outcome) => patch({ outcome })}
                debugCount={draft.debugCount}
                showDebugPrompt={draft.showDebugPrompt}
                onMarkWrong={handleMarkWrong}
              />
            </ResizablePanel>
          </ResizablePanelGroup>
        </ResizablePanel>
      </ResizablePanelGroup>

      <div className="flex justify-end animate-fade-in-up stagger-5">
        <button
          onClick={submit}
          disabled={!selected || submitting}
          className="rounded-full bg-ink text-white px-7 py-3 text-sm font-medium hover:bg-black disabled:opacity-40 hover-lift transition"
        >
          {submitting ? "Logging ascent…" : "Log ascent → schedule redo by tier"}
        </button>
      </div>
    </div>
  );
}