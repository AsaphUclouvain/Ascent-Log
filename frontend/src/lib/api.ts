const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const QUOTABLE_API_URL_LEGACY = "https://api.quotable.io"; // legacy external — now unused, use API_URL

// Log the API URL once for debugging
if (typeof window !== "undefined") {
  console.log(`[api] NEXT_PUBLIC_API_URL=${API}`);
}

async function req<T>(path: string, opts?: RequestInit): Promise<T> {
  const url = `${API}${path}`;
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { "Content-Type": "application/json" },
      ...opts,
    });
  } catch (e: any) {
    // Network error — backend not reachable, CORS blocked, wrong port, etc.
    const msg =
      `Failed to fetch ${url}\n` +
      `Backend at ${API} is not reachable.\n` +
      `• Is the backend running? Try: curl ${API}/health\n` +
      `• If you ran ./dev.sh, use http://localhost:3001 (local dev uses 8001), not http://localhost:3000\n` +
      `• If you use Docker, run: docker compose up --build -d && docker compose exec backend python seed.py\n` +
      `Original error: ${e?.message || e}`;
    throw new Error(msg);
  }
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`${res.status} ${text} (GET ${url})`);
  }
  if (res.status === 204) return null as T;
  return res.json();
}

export type Problem = {
  id: number;
  title: string;
  leetcode_url?: string;
  difficulty?: string;
  patterns: string[] | null;
  constraints_text?: string;
  description_html?: string | null;
  fetched_tags?: string[] | null;
  fetched_difficulty?: string | null;
  source_fetched_at?: string | null;
  fetch_source?: string | null;
  created_at?: string;
  attempts_count?: number;
};

export type Attempt = {
  id: number;
  problem_id: number;
  attempted_at?: string;
  mode: "neetcode_learning" | "daily_recognition" | "sql_practice";
  intake_seconds: number;
  solve_seconds: number;
  tier_reached: number;
  debug_attempts_count: number;
  outcome: "solved" | "unresolved" | "gave_up";
  brute_force_notes?: string;
  optimized_approach_notes?: string;
  thinking_log: { timestamp: string; note: string }[];
  confidence_before?: number;
  code_submission?: string;
};

export type RedoItem = {
  id: number;
  attempt_id: number;
  due_date: string;
  completed_at?: string | null;
  tier_at_creation?: number;
  status?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  last_reviewed_at?: string | null;
  snoozed_count?: number | null;
  reason?: string | null;
  problem_id?: number;
  problem_title?: string;
  difficulty?: string;
  patterns?: string[];
};

export type PatternStat = {
  pattern: string;
  total_attempts: number;
  tier_0_1_rate: number;
  avg_intake_seconds?: number | null;
  avg_solve_seconds?: number | null;
  last_attempted_at?: string | null;
  decay_score?: number | null; // legacy, now equals map_score
  // defensible single mastery signal
  mastery_score?: number | null;
  weighted_evidence?: number | null;
  solved_rate?: number | null;
  map_score?: number | null; // single honest signal 0..1 (mastery * recency * evidence)
  is_low_confidence?: boolean | null;
  confidence_note?: string | null;
  days_since_last?: number | null;
};

export type Calibration = {
  points: {
    attempt_id: number;
    problem_id: number;
    problem_title?: string;
    confidence_before: number;
    tier_reached: number;
    outcome: string;
    attempted_at?: string;
  }[];
  correlation?: number | null;
  avg_confidence_when_tier01?: number | null;
  avg_confidence_when_tier34?: number | null;
  mean_abs_error?: number | null;
  well_calibrated_rate?: number | null;
  overconfidence_rate?: number | null;
  underconfidence_rate?: number | null;
  total_points?: number | null;
  explanation?: string | null;
};

export type ReviewResponse = {
  problem: Problem;
  attempt: Attempt | null;
  attempt_count: number;
  all_attempt_ids: number[];
};

export type UploadedImage = {
  id: number;
  filename: string;
  content_type: string;
  size_bytes: number;
  created_at?: string | null;
};

export function imageUrl(id: number): string {
  return `${API}/images/${id}`;
}

export const api = {
  listProblems: (params?: Record<string,string>) => {
    const qs = params ? "?" + new URLSearchParams(params).toString() : "";
    return req<Problem[]>(`/problems/${qs}`);
  },
  getProblem: (id: number) => req<Problem>(`/problems/${id}`),
  review: (problemId: number, attemptId?: number) =>
    req<ReviewResponse>(`/problems/${problemId}/review${attemptId ? `?attempt_id=${attemptId}` : ""}`),
  quickAdd: (body: { leetcode_url: string; list_slug: string }) =>
    req<Problem>(`/problems/quick-add`, { method: "POST", body: JSON.stringify(body) }),
  manualEntry: async (body: {
    leetcode_url: string;
    title: string;
    difficulty: string;
    topics: string[];
    description_html: string;
    list_slug: string;
    force?: boolean;
  }): Promise<{ ok: boolean; conflict?: boolean }> => {
    try {
      await req<Problem>(`/problems/manual-entry`, {
        method: "POST",
        body: JSON.stringify({
          leetcode_url: body.leetcode_url,
          title: body.title,
          difficulty: body.difficulty,
          fetched_tags: body.topics,
          description_html: body.description_html,
          list_slug: body.list_slug,
          force: body.force,
        }),
      });
      return { ok: true };
    } catch (error) {
      if (error instanceof Error && error.message.startsWith("409 ")) {
        return { ok: false, conflict: true };
      }
      throw error;
    }
  },
  listProblemLists: () => req<{ id: number; name: string; slug: string; is_curated: boolean }[]>(`/problem-lists/`),
  createProblem: (body: Partial<Problem>) => req<Problem>(`/problems/`, { method: "POST", body: JSON.stringify(body)}),
  
  listAttempts: (problem_id?: number) => req<Attempt[]>(`/attempts/${problem_id ? `?problem_id=${problem_id}` : ""}`),
  createAttempt: (body: any) => req<Attempt>(`/attempts/`, { method: "POST", body: JSON.stringify(body)}),
  debugAttempt: (id: number) => req<{debug_attempts_count:number, cap_reached:boolean, message:string, suggested_tier?:number}>(`/attempts/${id}/debug-attempt`, { method: "POST"}),

  redoQueue: (due_before?: string, list?: string, opts?: { include_completed?: boolean; include_superseded?: boolean; status?: string }) => {
    const p = new URLSearchParams();
    if (due_before) p.set("due_before", due_before);
    if (list) p.set("list", list);
    if (opts?.include_completed) p.set("include_completed", "true");
    if (opts?.include_superseded) p.set("include_superseded", "true");
    if (opts?.status) p.set("status", opts.status);
    const qs = p.toString() ? `?${p.toString()}` : "";
    return req<RedoItem[]>(`/redo-queue/${qs}`);
  },
  completeRedo: (id: number) => req<any>(`/redo-queue/${id}/complete`, { method: "POST"}),
  snoozeRedo: (id: number, days=1, reason?: string) => {
    // Prefer JSON body for intentional snoozing with reason; fallback to query for legacy
    if (reason !== undefined) {
      return req<any>(`/redo-queue/${id}/snooze`, { method: "POST", body: JSON.stringify({ days, reason }) });
    }
    return req<any>(`/redo-queue/${id}/snooze?days=${days}`, { method: "POST"});
  },

  patternStats: (list?: string) => {
    const qs = list ? `?list=${encodeURIComponent(list)}` : "";
    return req<PatternStat[]>(`/stats/patterns${qs}`);
  },
  calibration: (list?: string) => {
    const qs = list ? `?list=${encodeURIComponent(list)}` : "";
    return req<Calibration>(`/stats/calibration${qs}`);
  },
  health: () => req<{status:string, db:string}>(`/health`),

  uploadImage: async (file: File): Promise<UploadedImage> => {
    let res: Response;
    try {
      res = await fetch(`${API}/images/`, {
        method: "POST",
        headers: {
          "Content-Type": file.type || "application/octet-stream",
          "X-Filename": encodeURIComponent(file.name),
        },
        body: file,
      });
    } catch (e: any) {
      throw new Error(`Failed to upload image to ${API}/images/: ${e?.message || e}`);
    }
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`${res.status} ${text} (POST ${API}/images/)`);
    }
    return res.json();
  },

  // Quotes — Hugging Face asuender/motivational-quotes
  listQuotes: (params?: Record<string,string>) => {
    const qs = params ? "?" + new URLSearchParams(params).toString() : "";
    return req<Quote[]>(`/quotes/${qs}`);
  },
  randomQuote: () => req<Quote>(`/quotes/random`),
  getQuote: (id: number) => req<Quote>(`/quotes/${id}`),
  motivationToday: () => req<{quote:string, author:string, id?:number}>(`/motivation/today`),
  motivationRandom: () => req<{quote:string, author:string, id?:number}>(`/motivation/random`),

  // Toolbox — Python fundamentals practice
  toolboxTopics: () => req<ToolboxTopicSummary[]>(`/toolbox/topics`),
  toolboxTopic: (slug: string) => req<ToolboxTopicDetail>(`/toolbox/topics/${encodeURIComponent(slug)}`),
  toolboxAttempts: (slug: string) => req<ToolboxAttempt[]>(`/toolbox/topics/${encodeURIComponent(slug)}/attempts`),
  toolboxRun: (slug: string, code: string) =>
    req<ToolboxRunResult>(`/toolbox/topics/${encodeURIComponent(slug)}/run`, { method: "POST", body: JSON.stringify({ code }) }),
  toolboxRecordAttempt: (slug: string, body: { code: string; confidence: number; note?: string }) =>
    req<ToolboxAttempt>(`/toolbox/topics/${encodeURIComponent(slug)}/attempts`, { method: "POST", body: JSON.stringify(body) }),
};

export const API_URL = API;
// Quotes DB — populated via backend/backfill_quotes.py from huggingface.co/datasets/asuender/motivational-quotes/viewer
export const QUOTABLE_API_URL = API; // legacy alias — now points to our backend, not api.quotable.io (avoids CORS, uses local DB)

export type Quote = {
  id: number;
  quote: string;
  author?: string | null;
  prompt?: string | null;
  dataset_config?: string | null;
  fetch_source?: string | null;
  source_fetched_at?: string | null;
  created_at?: string;
};

// Toolbox — Python fundamentals practice (static catalog + persisted attempts)
export type ToolboxStatus = "New" | "Needs review" | "Practiced" | "Reliable";

export type ToolboxTopicSummary = {
  slug: string;
  name: string;
  category: string;
  description: string;
  status?: ToolboxStatus | string | null;
  last_practiced_at?: string | null;
  due_for_review?: boolean | null;
  attempts_count: number;
};

export type ToolboxTopicDetail = {
  slug: string;
  name: string;
  category: string;
  description: string;
  recognition: string;
  contract: string;
  invariant: string;
  complexity: string;
  signature: string;
  starter: string;
  prompt: string;
  prelude?: string;
  reference?: string | null;
  examples: { title: string; code: string }[];
  tests: { name: string; run: string; expected?: any }[];
  mistakes: string[];
  status?: ToolboxStatus | string | null;
  last_practiced_at?: string | null;
  due_for_review?: boolean | null;
  attempts_count: number;
};

export type ToolboxTestResult = {
  name: string;
  passed: boolean;
  expected?: any;
  actual?: any;
  error?: string | null;
};

export type ToolboxRunResult = {
  status: "ok" | "syntax_error" | "runtime_error" | "timeout" | "rejected";
  message?: string | null;
  passed: number;
  total: number;
  results: ToolboxTestResult[];
};

export type ToolboxAttempt = {
  id: number;
  topic_slug: string;
  created_at?: string | null;
  passed: boolean;
  confidence?: number | null;
  submitted_code?: string | null;
  test_summary?: any;
  note?: string | null;
};
