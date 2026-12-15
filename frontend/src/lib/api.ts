/**
 * Browser calls go to same-origin `/api/*`, which Next.js rewrites to the
 * backend (see next.config.mjs). Keeping the API on the app's own origin is
 * what lets the httpOnly session cookie work without third-party cookies.
 * NEXT_PUBLIC_API_URL can still point straight at a backend for local setups.
 */
import { localDateString, userTimeZone } from "./dates";
import type { CodeLink } from "./codeLinks";
import { isPublicPath, loginPath } from "./routes";
import type { SolutionVersion } from "./solutionVersions";

const API = process.env.NEXT_PUBLIC_API_URL || "/api";

/** An existing problem the Add Problem entry would duplicate (409 "problem_exists"):
 * "link" is the same root link, "title" the same title (case and spacing ignored). */
export type ProblemConflict = {
  canOverwrite: boolean;
  matches: { id: number; title: string; source: string | null; url: string | null; fields: ("link" | "title")[] }[];
};
export type AddProblemResult = { ok: true } | { ok: false; conflict?: ProblemConflict };

export class ApiError extends Error {
  status: number;
  /** Machine-readable code when the backend sends one, e.g. "redo_locked". */
  code?: string;
  /** The rest of a structured error body (e.g. due_date for "redo_locked"). */
  details?: Record<string, unknown>;
  constructor(status: number, message: string, details?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.details = details;
    this.code = typeof details?.code === "string" ? details.code : undefined;
  }
}

/** The `detail` object of a structured error body, or undefined. */
function structuredDetail(text: string): Record<string, unknown> | undefined {
  try {
    const d = JSON.parse(text)?.detail;
    return d && typeof d === "object" && !Array.isArray(d) ? d : undefined;
  } catch {
    return undefined;
  }
}

function detailFrom(text: string): string {
  try {
    const body = JSON.parse(text);
    if (typeof body?.detail === "string") return body.detail;
    if (typeof body?.detail?.message === "string") return body.detail.message;
    if (Array.isArray(body?.detail)) {
      return body.detail
        .map((d: { loc?: unknown[]; msg?: string }) => {
          const field = Array.isArray(d.loc) ? d.loc[d.loc.length - 1] : "";
          const msg = (d.msg || "").replace(/^Value error, /, "");
          return field && field !== "body" ? `${field}: ${msg}` : msg;
        })
        .join(". ");
    }
  } catch {
    /* not JSON */
  }
  const trimmed = text.trim();
  if (/^<(?:!doctype\s+html|html|head|body)\b/i.test(trimmed)) return "";
  return trimmed;
}

function goToLogin() {
  if (typeof window === "undefined") return;
  const { pathname, search } = window.location;
  if (isPublicPath(pathname)) return;
  window.location.assign(loginPath(pathname + search));
}

async function req<T>(path: string, opts?: RequestInit & { allowAnonymous?: boolean }): Promise<T> {
  const url = `${API}${path}`;
  const { allowAnonymous, ...init } = opts || {};
  let res: Response;
  try {
    res = await fetch(url, {
      credentials: "include",
      ...init,
      headers: { "Content-Type": "application/json", ...(init.headers || {}) },
    });
  } catch (e: any) {
    throw new Error(`Can't reach the server. Check your connection and try again. (${e?.message || e})`);
  }
  if (!res.ok) {
    const text = await res.text();
    if (res.status === 401 && !allowAnonymous) goToLogin();
    throw new ApiError(res.status, detailFrom(text) || `Request failed (${res.status})`, structuredDetail(text));
  }
  if (res.status === 204) return null as T;
  return res.json();
}

export type User = {
  id: number;
  email: string;
  display_name?: string | null;
  created_at?: string | null;
};

export type Mastery = {
  problem_id: number;
  attempts: number;
  /** 0-100; every logged attempt moves it. */
  weight: number;
  /** Mastered at this weight (80). */
  threshold: number;
  mastered: boolean;
};

export type RedoLock = { problem_id: number; locked: boolean; due_date?: string | null };
/** Earlier logged attempts on one problem and the wrong tries they used. */
export type ProblemHistory = { problem_id: number; attempts: number; wrong_tries: number };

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
  /** The site the problem comes from (see Source). Never a group. */
  source?: SourceSlug | null;
  source_url?: string | null;
  created_at?: string;
  /** The groups the problem is in, for the signed-in user. */
  groups?: string[];
};

/** Where a problem comes from. Picked on the Add Problem page only; never a tab or a filter. */
export type SourceSlug = "leetcode" | "datalemur";
export type Source = { slug: SourceSlug; name: string };

/** A study set the session tabs and filters show (NeetCode 150, Blind 75, ...). */
export type Group = { slug: string; name: string; per_user: boolean };

/** The tab and filter that shows every problem. Not a group. */
export const ALL_GROUP = "all";

/** The session tab an attempt was logged from: All or a group slug. */
export type AttemptMode = string;

export type Attempt = {
  id: number;
  problem_id: number;
  problem_title?: string | null;
  attempted_at?: string;
  mode: AttemptMode;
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
  /** Walkthrough links from optimized_approach_notes spans to code_submission lines. */
  code_links: CodeLink[];
  /** The earlier attempt whose solution this one started from; null when written from scratch. */
  based_on_attempt_id?: number | null;
  /** Set on the response to logging an attempt. */
  mastery_weight_before?: number | null;
  mastery_weight?: number | null;
  mastered?: boolean | null;
  just_mastered?: boolean | null;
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
  mastery_weight?: number | null;
  mastered?: boolean | null; // a weight of 80 alone is not mastery
  snoozes_left?: number | null;
};

/** Logged attempts per day in one range, counted in the user's time zone (GET /stats/activity). */
export type Activity = {
  start: string;
  end: string;
  tz: string;
  /** Active days only. */
  days: { day: string; attempts: number; solved: number }[];
  total_attempts: number;
  active_days: number;
  solved_attempts: number;
  /** Distinct problems with a solved attempt in the range. */
  problems_solved: number;
  solved_by_difficulty: Record<string, number>;
  /** Solved attempts that reached T0..T4. */
  tiers: number[];
  /** Unresolved and given-up attempts. */
  unresolved: number;
  /** The user's first logged day ever. */
  first_day?: string | null;
};

/** The practice streak (GET /stats/streak): consecutive days with a logged attempt, solved or not, or a session started. */
export type Streak = {
  current: number;
  best: number;
  /** Today already counts. When false, `current` is the run that ended yesterday, still unbroken. */
  today_counted: boolean;
  last_day?: string | null;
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
  // mastery map (backend/app/services/mastery_map.py)
  problem_count?: number;
  map_count?: number; // min(problem_count, cap)
  mastered_count?: number;
  avg_peak_weight?: number; // hover only: mean of peak weights, untried = 0
  rings?: MapRing[]; // the pattern's rings, skipped ones left out
  ring_index?: number; // last ring passed (0 = none)
  next_ring?: MapRing | null;
  ring_fill?: number; // 0..1 through next_ring
  map_level?: number; // 0..ring_count, where the curve is drawn
  map_progress?: number; // mastered + partial credit of unmastered problems, 0..map_count
  ring_count?: number;
  at_ceiling?: boolean;
};

export type MapRing = { index: number; percent: number; problems: number };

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

/** The account's data as a JSON download (Settings → Your data). A plain link, so the browser saves it. */
export const ACCOUNT_EXPORT_URL = `${API}/account/export`;

export function imageUrl(id: number): string {
  return `${API}/images/${id}`;
}

export const api = {
  me: () => req<User>(`/auth/me`, { allowAnonymous: true }),
  login: (body: { email: string; password: string }) =>
    req<User>(`/auth/login`, { method: "POST", body: JSON.stringify(body), allowAnonymous: true }),
  register: (body: { email: string; password: string; display_name?: string }) =>
    req<User>(`/auth/register`, { method: "POST", body: JSON.stringify(body), allowAnonymous: true }),
  logout: () => req<null>(`/auth/logout`, { method: "POST", allowAnonymous: true }),
  updateProfile: (body: { display_name: string | null }) =>
    req<User>(`/account/profile`, { method: "PATCH", body: JSON.stringify(body) }),
  changePassword: (body: { current_password: string; new_password: string }) =>
    req<null>(`/account/password`, { method: "POST", body: JSON.stringify(body) }),
  otherSessions: () => req<{ others: number }>(`/account/sessions`),
  signOutOthers: () => req<{ others: number }>(`/account/sessions/sign-out-others`, { method: "POST" }),
  deleteAccount: (password: string) =>
    req<null>(`/account`, { method: "DELETE", body: JSON.stringify({ password }) }),
  mastery: (problem_id?: number) => req<Mastery[]>(`/attempts/mastery${problem_id ? `?problem_id=${problem_id}` : ""}`),
  listProblems: (params?: Record<string,string>) => {
    const qs = params ? "?" + new URLSearchParams(params).toString() : "";
    return req<Problem[]>(`/problems/${qs}`);
  },
  getProblem: (id: number) => req<Problem>(`/problems/${id}`),
  review: (problemId: number, attemptId?: number) =>
    req<ReviewResponse>(`/problems/${problemId}/review${attemptId ? `?attempt_id=${attemptId}` : ""}`),
  addProblem: async (body: {
    source: SourceSlug;
    url: string;
    title: string;
    difficulty: string;
    topics: string[];
    description_html: string;
    category?: string | null;
    force?: boolean;
  }): Promise<AddProblemResult> => {
    try {
      await req<Problem>(`/problems/add`, {
        method: "POST",
        body: JSON.stringify({
          source: body.source,
          url: body.url,
          title: body.title,
          difficulty: body.difficulty,
          fetched_tags: body.topics,
          description_html: body.description_html,
          category: body.category ?? null,
          force: body.force,
        }),
      });
      return { ok: true };
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        const d = error.details ?? {};
        return {
          ok: false,
          conflict: {
            canOverwrite: d.can_overwrite === true,
            matches: Array.isArray(d.matches) ? (d.matches as ProblemConflict["matches"]) : [],
          },
        };
      }
      throw error;
    }
  },
  listGroups: () => req<Group[]>(`/problems/groups`),
  /** A problem's page on its source, fetched by the API (browsers cannot read other sites). */
  fetchSourcePage: (source: SourceSlug, slug: string) =>
    req<{ url: string; body: string }>(
      `/problems/source-page?source=${encodeURIComponent(source)}&slug=${encodeURIComponent(slug)}`
    ),
  
  listAttempts: (problem_id?: number) => req<Attempt[]>(`/attempts/${problem_id ? `?problem_id=${problem_id}` : ""}`),
  createAttempt: (body: any) => req<Attempt>(`/attempts/`, { method: "POST", body: JSON.stringify({ client_date: localDateString(), time_zone: userTimeZone(), ...body })}),
  saveCodeLinks: (attemptId: number, code_links: CodeLink[]) =>
    req<Attempt>(`/attempts/${attemptId}`, { method: "PUT", body: JSON.stringify({ code_links }) }),
  latestSolution: (problem_id: number) => req<SolutionVersion | null>(`/attempts/latest-solution?problem_id=${problem_id}`),
  problemHistory: (problem_id: number) => req<ProblemHistory>(`/attempts/history?problem_id=${problem_id}`),
  redoLock: (problem_id: number) => req<RedoLock>(`/attempts/lock?problem_id=${problem_id}&today=${localDateString()}`),

  redoQueue: (due_before?: string, group?: string, opts?: { include_completed?: boolean; include_superseded?: boolean; status?: string }) => {
    const p = new URLSearchParams();
    if (due_before) p.set("due_before", due_before);
    if (group) p.set("group", group);
    if (opts?.include_completed) p.set("include_completed", "true");
    if (opts?.include_superseded) p.set("include_superseded", "true");
    if (opts?.status) p.set("status", opts.status);
    const qs = p.toString() ? `?${p.toString()}` : "";
    return req<RedoItem[]>(`/redo-queue/${qs}`);
  },
  completeRedo: (id: number) => req<any>(`/redo-queue/${id}/complete?today=${localDateString()}`, { method: "POST"}),
  snoozeRedo: (id: number, days=1, reason?: string) => {
    // Prefer JSON body for intentional snoozing with reason; fallback to query for legacy
    if (reason !== undefined) {
      return req<any>(`/redo-queue/${id}/snooze`, { method: "POST", body: JSON.stringify({ days, reason }) });
    }
    return req<any>(`/redo-queue/${id}/snooze?days=${days}`, { method: "POST"});
  },

  patternStats: (group?: string) => {
    const qs = group ? `?group=${encodeURIComponent(group)}` : "";
    return req<PatternStat[]>(`/stats/patterns${qs}`);
  },
  activity: (start: string, end: string, tz: string) =>
    req<Activity>(`/stats/activity?start=${start}&end=${end}&tz=${encodeURIComponent(tz)}`),
  streak: (tz: string) => req<Streak>(`/stats/streak?tz=${encodeURIComponent(tz)}`),
  /** Today counts toward the streak: the user started work in a session. Same day again changes nothing. */
  markPracticeDay: (tz: string) => req<Streak>(`/stats/practice-days?tz=${encodeURIComponent(tz)}`, { method: "POST" }),
  calibration: (group?: string) => {
    const qs = group ? `?group=${encodeURIComponent(group)}` : "";
    return req<Calibration>(`/stats/calibration${qs}`);
  },
  health: () => req<{status:string, db:string}>(`/health`),

  uploadImage: async (file: File): Promise<UploadedImage> => {
    let res: Response;
    try {
      res = await fetch(`${API}/images/`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": file.type || "application/octet-stream",
          "X-Filename": encodeURIComponent(file.name),
        },
        body: file,
      });
    } catch (e: any) {
      throw new Error(`Image upload failed: can't reach the server. (${e?.message || e})`);
    }
    if (!res.ok) {
      const text = await res.text();
      if (res.status === 401) goToLogin();
      throw new ApiError(res.status, detailFrom(text) || `Image upload failed (${res.status})`);
    }
    return res.json();
  },

  // The home page quote (backend/app/routers/motivation.py)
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
