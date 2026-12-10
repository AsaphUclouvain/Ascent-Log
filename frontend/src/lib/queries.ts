import { keepPreviousData, useQuery, useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, Problem, Attempt, RedoItem, PatternStat, Calibration, ReviewResponse, ToolboxAttempt, ToolboxRunResult, ToolboxTopicDetail, ToolboxTopicSummary } from "./api";

// keys — stable, serializable
export const qk = {
  problems: (params?: Record<string,string>) => ["problems", params ?? {}] as const,
  problem: (id: number) => ["problem", id] as const,
  review: (problemId: number, attemptId?: number) => ["review", problemId, attemptId ?? "latest"] as const,
  attempts: (problemId?: number) => ["attempts", problemId ?? "all"] as const,
  redoQueue: (dueBefore?: string) => ["redoQueue", dueBefore ?? "all"] as const,
  patternStats: () => ["patternStats"] as const,
  calibration: () => ["calibration"] as const,
  health: () => ["health"] as const,
};

// ---------- problems ----------
export function useProblems(params?: Record<string,string>) {
  return useQuery({
    queryKey: qk.problems(params),
    queryFn: () => api.listProblems(params),
    staleTime: 10 * 60 * 1000,
  });
}

const PAGE_SIZE = 50;

export function useInfiniteProblems(params?: { search?: string; difficulty?: string; group?: string }) {
  const search = params?.search?.trim() ?? "";
  const difficulty = params?.difficulty && params.difficulty !== "All" ? params.difficulty : "";
  const group = params?.group?.trim() ?? "";

  return useInfiniteQuery({
    queryKey: qk.problems({ search, difficulty, group }),
    queryFn: ({ pageParam = 0 }) => api.listProblems({
      skip: String(pageParam),
      limit: String(PAGE_SIZE),
      ...(search ? { search } : {}),
      ...(difficulty ? { difficulty } : {}),
      ...(group ? { group } : {}),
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

export function useFetchProblem(opts?: { onSuccess?: () => void; onError?: (err: any) => void }) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (slug: string) => api.quickAdd({ leetcode_url: `https://leetcode.com/problems/${slug}/` }),
    onSuccess: (_data, _variables, _context) => {
      qc.invalidateQueries({ queryKey: ["problems"] });
      qc.invalidateQueries({ queryKey: ["problem"] });
      opts?.onSuccess?.();
    },
    onError: (err, _variables, _context) => {
      opts?.onError?.(err);
    },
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
export function useRedoLock(problemId?: number) {
  return useQuery({
    queryKey: ["redoLock", problemId ?? "none"],
    queryFn: () => api.redoLock(problemId as number),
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
      qc.invalidateQueries({ queryKey: qk.redoQueue() });
      qc.invalidateQueries({ queryKey: ["redoQueue"] });
      qc.invalidateQueries({ queryKey: qk.patternStats() });
      qc.invalidateQueries({ queryKey: qk.calibration() });
      qc.invalidateQueries({ queryKey: ["mastery"] });
      qc.invalidateQueries({ queryKey: ["redoLock"] });
    },
  });
}
export function useDebugAttempt() {
  return useMutation({
    mutationFn: (id: number) => api.debugAttempt(id),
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
    onSuccess: () => qc.invalidateQueries({ queryKey: ["redoQueue"] }),
  });
}
export function useSnoozeRedo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, days, reason }: { id: number; days?: number; reason?: string }) => api.snoozeRedo(id, days, reason),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["redoQueue"] }),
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

/** The sources the Add Problem page offers. */
export function useSources() {
  return useQuery({
    queryKey: ["sources"] as const,
    queryFn: () => api.listSources(),
    staleTime: 60 * 60 * 1000,
  });
}
export function useQuickAdd() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { leetcode_url: string }) => api.quickAdd(body),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["problems"] });
      qc.invalidateQueries({ queryKey: ["problem"] });
      qc.invalidateQueries({ queryKey: ["redoQueue"] });
      qc.invalidateQueries({ queryKey: ["patternStats"] });
    },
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
