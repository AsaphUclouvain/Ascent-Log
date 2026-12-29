import { keepPreviousData, useQuery, useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, Problem, Attempt, RedoItem, PatternStat, Calibration, ReviewResponse, ToolboxAttempt, ToolboxRunResult, ToolboxTopicDetail, ToolboxTopicSummary } from "./api";
import type { CodeLink } from "./codeLinks";

// keys — stable, serializable
export const qk = {
  problems: (params?: Record<string,string>) => ["problems", params ?? {}] as const,
  problem: (id: number) => ["problem", id] as const,
  patterns: (group?: string) => ["patterns", group ?? "all"] as const,
  review: (problemId: number, attemptId?: number) => ["review", problemId, attemptId ?? "latest"] as const,
  attempts: (problemId?: number) => ["attempts", problemId ?? "all"] as const,
  redoQueue: (dueBefore?: string) => ["redoQueue", dueBefore ?? "all"] as const,
  patternStats: () => ["patternStats"] as const,
  calibration: () => ["calibration"] as const,
  activity: (start: string, end: string, tz: string) => ["activity", start, end, tz] as const,
  streak: (tz: string) => ["streak", tz] as const,
  health: () => ["health"] as const,
  sessionTimer: () => ["sessionTimer"] as const,
};

// ---------- problems ----------
const PAGE_SIZE = 50;

export function useInfiniteProblems(params?: { search?: string; difficulty?: string; group?: string; pattern?: string }) {
  const search = params?.search?.trim() ?? "";
  const difficulty = params?.difficulty && params.difficulty !== "All" ? params.difficulty : "";
  const group = params?.group?.trim() ?? "";
  const pattern = params?.pattern?.trim() ?? "";

  return useInfiniteQuery({
    queryKey: qk.problems({ search, difficulty, group, pattern }),
    queryFn: ({ pageParam = 0 }) => api.listProblems({
      skip: String(pageParam),
      limit: String(PAGE_SIZE),
      ...(search ? { search } : {}),
      ...(difficulty ? { difficulty } : {}),
      ...(group ? { group } : {}),
      ...(pattern ? { pattern } : {}),
    }),
    getNextPageParam: (lastPage, _allPages, lastPageParam) => {
      if (!lastPage || lastPage.length < PAGE_SIZE) return undefined;
      return (lastPageParam ?? 0) + PAGE_SIZE;
    },
    initialPageParam: 0,
    placeholderData: keepPreviousData,
    staleTime: 10 * 60 * 1000,
  });
}

export function useProblem(id: number | null, opts?: { enabled?: boolean }) {
  return useQuery({
    queryKey: qk.problem(id as number),
    queryFn: () => api.getProblem(id as number),
    enabled: (opts?.enabled ?? true) && typeof id === "number" && !Number.isNaN(id as number),
    staleTime: 10 * 60 * 1000,
  });
}
export function useReview(problemId: number | null, attemptId?: number | null) {
  return useQuery({
    queryKey: qk.review(problemId as number, attemptId ?? undefined),
    queryFn: () => api.review(problemId as number, attemptId ?? undefined),
    enabled: typeof problemId === "number" && !Number.isNaN(problemId as number),
    staleTime: 30_000,
  });
}

// ---------- attempts ----------
export function useAttempts(problemId?: number) {
  return useQuery({
    queryKey: qk.attempts(problemId),
    queryFn: () => api.listAttempts(problemId),
    staleTime: 30_000,
  });
}
export function useMastery(problemId?: number) {
  return useQuery({
    queryKey: ["mastery", problemId ?? "all"],
    queryFn: () => api.mastery(problemId),
    staleTime: 30_000,
  });
}
export function useAttemptSummaries() {
  return useQuery({
    queryKey: ["attemptSummaries"],
    queryFn: () => api.attemptSummaries(),
    staleTime: 30_000,
  });
}
export function useRedoLock(problemId?: number) {
  return useQuery({
    queryKey: ["redoLock", problemId ?? "none"],
    queryFn: () => api.redoLock(problemId as number),
    enabled: !!problemId,
    staleTime: 30_000,
  });
}
export function useProblemHistory(problemId?: number) {
  return useQuery({
    queryKey: ["problemHistory", problemId ?? "none"],
    queryFn: () => api.problemHistory(problemId as number),
    enabled: !!problemId,
    staleTime: 30_000,
  });
}
/** The problem's newest saved solution: what a redo's editors start from (null: none yet). */
export function useLatestSolution(problemId?: number | null) {
  return useQuery({
    queryKey: ["latestSolution", problemId ?? "none"],
    queryFn: () => api.latestSolution(problemId as number),
    enabled: !!problemId,
    staleTime: 30_000,
  });
}
export function useCreateAttempt() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: any) => api.createAttempt(body),
    onSuccess: (_data, vars) => {
      // problem attempts + global attempts + stats + redo all may change
      qc.invalidateQueries({ queryKey: qk.attempts(vars.problem_id) });
      qc.invalidateQueries({ queryKey: qk.attempts(undefined) });
      qc.invalidateQueries({ queryKey: ["attemptSummaries"] });
      qc.invalidateQueries({ queryKey: qk.redoQueue() });
      qc.invalidateQueries({ queryKey: ["redoQueue"] });
      qc.invalidateQueries({ queryKey: qk.patternStats() });
      qc.invalidateQueries({ queryKey: qk.calibration() });
      qc.invalidateQueries({ queryKey: ["mastery"] });
      qc.invalidateQueries({ queryKey: ["redoLock"] });
      qc.invalidateQueries({ queryKey: ["problemHistory"] });
      // The new attempt is the problem's newest version and a new entry in its review.
      qc.invalidateQueries({ queryKey: ["latestSolution", vars.problem_id] });
      qc.invalidateQueries({ queryKey: ["review", vars.problem_id] });
      qc.invalidateQueries({ queryKey: ["activity"] });
      qc.invalidateQueries({ queryKey: ["streak"] });
      // Logging closed the server's session clock.
      qc.setQueryData(qk.sessionTimer(), null);
    },
  });
}
/** Replaces an attempt's walkthrough links; the review views of its problem reload. */
export function useSaveCodeLinks(problemId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ attemptId, links }: { attemptId: number; links: CodeLink[] }) => api.saveCodeLinks(attemptId, links),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["review", problemId] });
      qc.invalidateQueries({ queryKey: qk.attempts(problemId) });
    },
  });
}
// ---------- redo ----------
export type RedoQueueOpts = { include_completed?: boolean; include_superseded?: boolean; status?: string };
export function useRedoQueue(dueBefore?: string, list?: string, opts?: RedoQueueOpts) {
  const incCompleted = opts?.include_completed ?? false;
  const incSup = opts?.include_superseded ?? false;
  const status = opts?.status;
  return useQuery({
    queryKey: [...qk.redoQueue(dueBefore), list ?? "all", incCompleted ? "inc" : "active", incSup ? "sup" : "no-sup", status ?? "any"] as const,
    queryFn: () => api.redoQueue(dueBefore, list, { include_completed: incCompleted, include_superseded: incSup, status }),
    staleTime: 30_000,
  });
}
export function useCompleteRedo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api.completeRedo(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["redoQueue"] });
      qc.invalidateQueries({ queryKey: ["redoLock"] });
    },
  });
}
export function useSnoozeRedo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, days, reason }: { id: number; days?: number; reason?: string }) => api.snoozeRedo(id, days, reason),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["redoQueue"] });
      qc.invalidateQueries({ queryKey: ["redoLock"] });
    },
  });
}

/** The groups for the session tabs and filters, in order ("All" comes first and is not one). */
export function useGroups() {
  return useQuery({
    queryKey: ["groups"] as const,
    queryFn: () => api.listGroups(),
    staleTime: 60 * 60 * 1000,
  });
}

/** Pattern names in the user's catalogue, or in one group of it, A to Z. */
export function usePatterns(group?: string) {
  return useQuery({
    queryKey: qk.patterns(group),
    queryFn: () => api.listPatterns(group),
    staleTime: 10 * 60 * 1000,
  });
}

// ---------- toolbox ----------
export function useToolboxTopics() {
  return useQuery({
    queryKey: ["toolboxTopics"] as const,
    queryFn: () => api.toolboxTopics(),
    staleTime: 30_000,
  });
}
export function useToolboxTopic(slug: string | null) {
  return useQuery({
    queryKey: ["toolboxTopic", slug ?? ""] as const,
    queryFn: () => api.toolboxTopic(slug as string),
    enabled: !!slug,
    staleTime: 30_000,
  });
}
export function useToolboxAttempts(slug: string | null) {
  return useQuery({
    queryKey: ["toolboxAttempts", slug ?? ""] as const,
    queryFn: () => api.toolboxAttempts(slug as string),
    enabled: !!slug,
    staleTime: 30_000,
  });
}
export function useToolboxRun() {
  return useMutation({
    mutationFn: ({ slug, code }: { slug: string; code: string }) => api.toolboxRun(slug, code),
  });
}
export function useToolboxRecordAttempt() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ slug, code, confidence, note }: { slug: string; code: string; confidence: number; note?: string }) =>
      api.toolboxRecordAttempt(slug, { code, confidence, note }),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ["toolboxTopics"] });
      qc.invalidateQueries({ queryKey: ["toolboxTopic", vars.slug] });
      qc.invalidateQueries({ queryKey: ["toolboxAttempts", vars.slug] });
    },
  });
}

// ---------- stats ----------
export function useActivity(start: string, end: string, tz: string) {
  return useQuery({
    queryKey: qk.activity(start, end, tz),
    queryFn: () => api.activity(start, end, tz),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
}
export function useStreak(tz: string) {
  return useQuery({ queryKey: qk.streak(tz), queryFn: () => api.streak(tz), staleTime: 60_000 });
}
/** Marks today as a practice day; the answer is the new streak, so the cache takes it as is. */
export function useMarkPracticeDay() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (tz: string) => api.markPracticeDay(tz),
    onSuccess: (streak, tz) => qc.setQueryData(qk.streak(tz), streak),
  });
}
// ---------- session clock (decision 87) ----------
/** The server's session clock. Asked again whenever the tab comes back (from LeetCode, say). */
export function useSessionTimerQuery() {
  return useQuery({ queryKey: qk.sessionTimer(), queryFn: api.sessionTimer, staleTime: 0, refetchOnWindowFocus: true });
}
export function useSessionPhase() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.setSessionPhase,
    onSuccess: (snap) => qc.setQueryData(qk.sessionTimer(), snap),
  });
}
export function useResetSessionTimer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.resetSessionTimer,
    onSuccess: () => qc.setQueryData(qk.sessionTimer(), null),
  });
}
export function usePatternStats(group?: string) {
  return useQuery({
    queryKey: [...qk.patternStats(), group ?? "neetcode-150"] as const,
    queryFn: () => api.patternStats(group),
    staleTime: 60_000,
  });
}
export function useCalibration(group?: string) {
  return useQuery({
    queryKey: [...qk.calibration(), group ?? "all"] as const,
    queryFn: () => api.calibration(group),
    staleTime: 60_000,
  });
}
