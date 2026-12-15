"use client";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { ALL_GROUP, ApiError, type Problem } from "@/lib/api";
import { useInfiniteProblems, useCreateAttempt, useRedoLock, useMastery, useProblemHistory, useGroups } from "@/lib/queries";
import { previewAttempt, WRONG_TRIES_CAP } from "@/lib/mastery";
import { localDateString, longDate } from "@/lib/dates";
import ApiErrorBanner from "@/components/ui/ApiErrorBanner";
import TabbedMarkdownEditor from "@/components/problems/TabbedMarkdownEditor";
import { ResizablePanelGroup, ResizablePanel } from "@/components/resizable";
import { TimerBar } from "@/components/session/TimerBar";
import { ProblemPanel, type SessionTab } from "@/components/session/ProblemPanel";
import { ThinkingScratchpad } from "@/components/session/ThinkingScratchpad";
import { TierOutcomePanel } from "@/components/session/TierOutcomePanel";
import { DoneScreen } from "@/components/session/DoneScreen";
import { RedoLockToast } from "@/components/session/RedoLockToast";
import { useSessionDraft, readDraftUrlOverrides } from "@/hooks/useSessionDraft";
import { useMarkdownImages } from "@/hooks/useMarkdownImages";
import { useSessionTimer } from "@/hooks/useSessionTimer";
import { usePracticeDay } from "@/hooks/usePracticeDay";
import { useProblemSelection } from "@/hooks/useProblemSelection";
import { useScrollRestoration } from "@/hooks/useScrollRestoration";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useStartingVersion } from "@/hooks/useStartingVersion";
import { VersionNotice } from "@/components/session/VersionNotice";
import { basedOn } from "@/lib/solutionVersions";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { clearAllScrollKeys, saveScrollFor } from "@/lib/sessionKeys";
import SessionLoading from "@/components/session/SessionLoading";
import { ButtonBusy } from "@/components/ui/Spinner";
import Link from "next/link";
import { ROUTES } from "@/lib/routes";
import { Link2 } from "lucide-react";
import { codeLanguage } from "@/lib/sources";
import { reanchorLinks } from "@/lib/codeLinks";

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

  // Read once: query parameters take priority over the stored draft.
  const [urlOverrides] = useState(() => readDraftUrlOverrides(searchParams));
  const { draft, patch, hydrated: draftHydrated, clearDraft } = useSessionDraft(urlOverrides);
  const markdownImages = useMarkdownImages();
  const [done, setDone] = useState<any>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Tabs: All, then the groups. A tab from an old link or draft that is no group falls back to All.
  const { data: groups } = useGroups();
  const tabs = useMemo<SessionTab[]>(
    () => [{ slug: ALL_GROUP, name: "All" }, ...(groups ?? [{ slug: "neetcode-150", name: "NeetCode 150" }])],
    [groups]
  );
  const activeTab = tabs.some((t) => t.slug === draft.mode) || !groups ? draft.mode : ALL_GROUP;
  const searchPrefix = useDebouncedValue(draft.query.trim(), 250);

  const {
    data: problemsData,
    isLoading: problemsLoading,
    isFetchingNextPage: problemsLoadingMore,
    hasNextPage,
    fetchNextPage,
    error: problemsError,
    refetch: refetchProblems,
  } = useInfiniteProblems({ search: searchPrefix, group: activeTab });
  const problems = useMemo(() => problemsData?.pages.flatMap((page: Problem[]) => page) ?? [], [problemsData]);
  const createAttemptMut = useCreateAttempt();

  const { selected, hydrated: selectionHydrated, selecting, selectProblem, clearSelection } = useProblemSelection({
    problems,
    draftHydrated,
    draftSelectedId: draft.selectedId,
    // Wrong tries belong to the problem they were made on: switching problems starts at 0.
    // (Earlier attempts' tries are kept server-side and shown via useProblemHistory.)
    onSelectedChange: (id) =>
      patch((d) => (d.selectedId === id ? { selectedId: id } : { selectedId: id, debugCount: 0, showDebugPrompt: false })),
    searchParams,
    router,
    onBeforeSwitch: saveScrollFor,
    suspended: !!done,
  });
  const ready = draftHydrated && selectionHydrated;
  // Redo lock: before its redo is due, the problem can be practised but not logged.
  const { data: lock } = useRedoLock(selected?.id);
  const lockedDue = lock?.locked && lock.problem_id === selected?.id ? lock.due_date ?? null : null;
  const [lockedUntil, setLockedUntil] = useState<string | null>(null); // the toast
  const closeToast = useCallback(() => setLockedUntil(null), []);
  useEffect(() => {
    if (lockedDue) setLockedUntil(lockedDue);
    else setLockedUntil(null);
  }, [lockedDue, selected?.id]);

  // Mastery preview (same rules as the backend): does this attempt complete mastery?
  const { data: masteryRows } = useMastery(selected?.id);
  const { data: history } = useProblemHistory(selected?.id);
  const earlierWrongTries = history?.problem_id === selected?.id ? history : undefined;
  const completesMastery = useMemo(() => {
    if (!selected || lockedDue) return false;
    const m = (masteryRows ?? []).find((x) => x.problem_id === selected.id);
    return previewAttempt({
      before: m?.weight ?? 0,
      wasMastered: !!m?.mastered,
      outcome: draft.outcome,
      tier: draft.tier,
      dueDate: lock?.due_date ?? null,
      today: localDateString(),
    }).completesMastery;
  }, [selected, lockedDue, masteryRows, draft.outcome, draft.tier, lock?.due_date]);

  // A redo starts from the problem's latest saved solution instead of empty editors.
  const version = useStartingVersion(selected?.id, draft, patch, ready && !done);

  useScrollRestoration(selected?.id ?? null, ready, !!done);
  useSessionTimer(draft.phase, (field) => patch((d) => ({ [field]: d[field] + 1 })));
  // Starting the timer on a problem counts today toward the streak, solved or not.
  usePracticeDay(draft.phase !== "idle" && !!selected);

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
      if (d.debugCount >= WRONG_TRIES_CAP) return { showDebugPrompt: true, tier: 4 };
      const nextCount = d.debugCount + 1;
      return { debugCount: nextCount, showDebugPrompt: nextCount >= WRONG_TRIES_CAP || d.showDebugPrompt };
    });
  };

  const submit = async () => {
    if (!selected) return;
    // Before its redo is due, the problem can be practised but not logged.
    if (lockedDue) {
      setLockedUntil(lockedDue);
      return;
    }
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
        mode: activeTab,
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
        // Uploading images rewrites their links in the text, so the spans move with their words.
        code_links: reanchorLinks(draft.codeLinks, notes.optimized, notes.code),
        based_on_attempt_id: basedOn(draft, selected.id),
      };
      const r = await createAttemptMut.mutateAsync(payload);
      setDone(r);
      setSubmitError(null);
      resetDraftAndScroll();
      window.scrollTo({ top: 0, behavior: "auto" });
    } catch (e: any) {
      const due = e instanceof ApiError && e.code === "redo_locked" ? e.details?.due_date : undefined;
      if (typeof due === "string") setLockedUntil(due);
      else setSubmitError(e.message || String(e));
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

  // The session's panes, built once and placed by the layout below.
  const timerBar = (
    <TimerBar
      phase={draft.phase}
      intakeSec={draft.intakeSec}
      solveSec={draft.solveSec}
      intakeGateOk={intakeGateOk}
      canStart={!!selected}
      outcome={draft.outcome}
      onStart={() => {
        if (!selected) return;
        // Resume where the session was paused; a fresh start begins with intake.
        if (draft.solveSec > 0) patch({ phase: "solve" });
        else patch({ phase: "intake" });
      }}
      onSolve={() => intakeGateOk && patch({ phase: "solve" })}
      onPause={() => patch({ phase: "idle" })}
      onReset={() => patch({ phase: "idle", intakeSec: 0, solveSec: 0, outcome: draft.outcome === "unresolved" ? "solved" : draft.outcome })}
      onMarkUnresolved={() => patch({ outcome: "unresolved" })}
    />
  );
  const problemPanel = (
    <ProblemPanel
      selected={selected}
      selecting={selecting}
      onBack={clearSelection}
      tabs={tabs}
      mode={activeTab}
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
  );
  const intakeEditor = (
    <TabbedMarkdownEditor
      warn={!intakeGateOk && draft.phase === "intake"}
      defaultTabId="input"
      focusOnMount
      imageController={markdownImages}
      tabs={[
        { id: "input", label: "Input", value: draft.intakeInput, onChange: (v: string) => patch({ intakeInput: v }), placeholder: "Arguments and types" },
        { id: "output", label: "Output", value: draft.intakeOutput, onChange: (v: string) => patch({ intakeOutput: v }), placeholder: "Return value" },
        { id: "constraints", label: "Constraints", value: draft.intakeConstraints, onChange: (v: string) => patch({ intakeConstraints: v }), placeholder: "Limits" },
        { id: "examples", label: "Examples", value: draft.intakeExamples, onChange: (v: string) => patch({ intakeExamples: v }), placeholder: "1–2 examples, edge cases" },
      ]}
    />
  );
  const scratchpad = (
    <ThinkingScratchpad thinkingLog={draft.thinkingLog} onAdd={addThought} />
  );
  const linkCount = reanchorLinks(draft.codeLinks, draft.optimized, draft.code).length;
  const approachEditor = (
    <TabbedMarkdownEditor
      warn={!intakeGateOk && draft.phase === "intake"}
      imageController={markdownImages}
      notice={
        selected && (
          <VersionNotice
            problemId={selected.id}
            base={draft.base}
            latest={version.latest}
            onLoad={version.loadLatest}
            onBlank={version.startBlank}
          />
        )
      }
      action={
        <Link
          href={ROUTES.walkthrough}
          title="Link parts of the optimized explanation to lines of code"
          data-testid="open-walkthrough"
          className="inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-surface px-2 py-1 text-[12px] font-medium text-ink-muted hover:border-accent hover:text-accent"
        >
          <Link2 size={13} aria-hidden />
          Walkthrough{linkCount > 0 ? ` · ${linkCount}` : ""}
        </Link>
      }
      tabs={[
        { id: "brute force notes", label: "Brute force", value: draft.brute, onChange: (v: string) => patch({ brute: v }), placeholder: "First naive idea" },
        { id: "optimized notes", label: "Optimized", value: draft.optimized, onChange: (v: string) => patch({ optimized: v }), placeholder: "Key insight" },
        {
          id: "final code",
          label: "Code",
          value: draft.code,
          onChange: (v: string) => patch({ code: v }),
          placeholder: "",
          code: true,
          language: codeLanguage(selected),
        },
      ]}
    />
  );
  const tierPanel = (
    <TierOutcomePanel
      tier={draft.tier}
      onTierChange={(tier) => patch({ tier })}
      outcome={draft.outcome}
      onOutcomeChange={(outcome) => patch({ outcome })}
      debugCount={draft.debugCount}
      earlierWrongTries={earlierWrongTries?.wrong_tries ?? 0}
      earlierAttempts={earlierWrongTries?.attempts ?? 0}
      showDebugPrompt={draft.showDebugPrompt}
      onMarkWrong={handleMarkWrong}
    />
  );

  return (
    <div
      className={
        isDesktop
          ? "flex h-[calc(100dvh-53px)] flex-col overflow-hidden"
          : "flex flex-col gap-2 px-2 pt-2 pb-24"
      }
    >
      {(problemsError || submitError) && (
        <div className="px-2 pt-2 space-y-2">
          {problemsError && <ApiErrorBanner error={(problemsError as any)?.message ?? null} onRetry={() => refetchProblems()} />}
          {submitError && <ApiErrorBanner error={submitError} onRetry={() => setSubmitError(null)} />}
        </div>
      )}

      {isDesktop ? (
        // Desktop: a full-viewport workspace like LeetCode. The split fills the
        // space under the nav edge to edge, and each pane scrolls on its own.
        <ResizablePanelGroup direction="horizontal" persistId="session.columns" className="min-h-0 flex-1 p-1.5">
          {/* ============================= LEFT COLUMN ============================= */}
          <ResizablePanel id="left" defaultSize={50} minSize={320}>
            <div className="flex h-full min-h-0 flex-col gap-1">
              {timerBar}
              <ResizablePanelGroup direction="vertical" persistId="session.left" className="flex-1">
                <ResizablePanel id="problem" defaultSize={60} minSize={280}>
                  {problemPanel}
                </ResizablePanel>
                <ResizablePanel id="approach" defaultSize={40} minSize={220}>
                  {approachEditor}
                </ResizablePanel>
              </ResizablePanelGroup>
            </div>
          </ResizablePanel>

          {/* ============================= RIGHT COLUMN ============================= */}
          <ResizablePanel id="right" defaultSize={50} minSize={320}>
            <ResizablePanelGroup direction="vertical" persistId="session.right" className="h-full">
              <ResizablePanel id="intake" defaultSize={38} minSize={200}>
                {intakeEditor}
              </ResizablePanel>
              <ResizablePanel id="scratchpad" defaultSize={31} minSize={180}>
                {scratchpad}
              </ResizablePanel>
              <ResizablePanel id="tier" defaultSize={31} minSize={220}>
                {tierPanel}
              </ResizablePanel>
            </ResizablePanelGroup>
          </ResizablePanel>
        </ResizablePanelGroup>
      ) : (
        // Phones and tablets: one tall scrolling column in the order the work
        // happens: problem, intake, scratchpad, approach and code, outcome.
        // (A 100dvh split would leave each pane a few pixels high.)
        <>
          {timerBar}
          <ResizablePanelGroup direction="vertical" persistId="session.stack" className="h-[1880px]">
            <ResizablePanel id="problem" defaultSize={29} minSize={280}>
              {problemPanel}
            </ResizablePanel>
            <ResizablePanel id="intake" defaultSize={19.5} minSize={200}>
              {intakeEditor}
            </ResizablePanel>
            <ResizablePanel id="scratchpad" defaultSize={16} minSize={180}>
              {scratchpad}
            </ResizablePanel>
            <ResizablePanel id="approach" defaultSize={19.5} minSize={220}>
              {approachEditor}
            </ResizablePanel>
            <ResizablePanel id="tier" defaultSize={16} minSize={220}>
              {tierPanel}
            </ResizablePanel>
          </ResizablePanelGroup>
        </>
      )}

      <div
        className={
          isDesktop
            ? "flex shrink-0 items-center justify-between gap-3 border-t border-line bg-surface px-4 py-2"
            : "fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t border-line bg-paper/95 px-3 py-2.5 backdrop-blur"
        }
      >
        <span className="text-[13px] text-ink-muted truncate" title={selected ? "Draft saved on this device until you log it" : undefined}>
          {selected ? <><span className="text-ink font-medium">{selected.title}</span> · draft saved</> : ""}
        </span>
        {lockedDue ? (
          <button
            onClick={() => setLockedUntil(lockedDue)}
            aria-disabled="true"
            title="This problem is in your redo queue. Practise freely; the attempt won't be logged."
            className="shrink-0 inline-flex items-center gap-2 rounded-md border border-line-strong bg-paper text-ink-muted px-4 py-2 text-sm font-medium cursor-not-allowed"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
            Locked until {longDate(lockedDue)}
          </button>
        ) : completesMastery ? (
          <button
            onClick={submit}
            disabled={!selected || submitting}
            title="Logging this solve brings the problem to mastery: it is your final submission for it."
            className="shrink-0 inline-flex items-center gap-2 rounded-md bg-accent text-white px-5 py-2 text-sm font-semibold hover:bg-accent-dark ring-2 ring-accent/30 disabled:opacity-40 transition"
          >
            {submitting ? (
              <ButtonBusy text="Logging" />
            ) : (
              <>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 21V4M5 4h11l-2 4 2 4H5" /></svg>
                Final submission
              </>
            )}
          </button>
        ) : (
          <button
            onClick={submit}
            disabled={!selected || submitting}
            className="shrink-0 rounded-md bg-accent text-white px-5 py-2 text-sm font-semibold hover:bg-accent-dark disabled:opacity-40 transition"
          >
            {submitting ? <ButtonBusy text="Logging" /> : "Log ascent"}
          </button>
        )}
      </div>
      {lockedUntil && <RedoLockToast dueDate={lockedUntil} onClose={closeToast} />}
    </div>
  );
}