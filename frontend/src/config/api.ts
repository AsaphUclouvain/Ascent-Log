/**
 * Every backend endpoint the app calls, in one place (paths match backend/app/routers).
 * lib/api.ts does the calling: cookies, errors, the sign-in redirect. Page links are
 * in lib/routes.ts, and links to LeetCode and DataLemur in lib/sources.
 *
 * Browser calls go to same-origin `/api/*`, which Next.js rewrites to the backend
 * (see next.config.mjs). Keeping the API on the app's own origin is what lets the
 * httpOnly session cookie work without third-party cookies. NEXT_PUBLIC_API_URL can
 * still point straight at a backend for local setups.
 *
 * Trailing slashes are part of the backend's paths ("/problems/"): keep them.
 */
import { withQuery, type Query } from "../lib/url";

export const API_BASE = process.env.NEXT_PUBLIC_API_URL || "/api";

/** The full URL of an endpoint, for a plain link or an <img> src. */
export const apiUrl = (path: string) => `${API_BASE}${path}`;

type Id = number | string;
const seg = (v: Id) => encodeURIComponent(String(v));

export const ENDPOINTS = {
  auth: {
    me: "/auth/me",
    login: "/auth/login",
    register: "/auth/register",
    logout: "/auth/logout",
  },
  account: {
    /** DELETE removes the account. */
    self: "/account",
    profile: "/account/profile",
    password: "/account/password",
    sessions: "/account/sessions",
    signOutOthers: "/account/sessions/sign-out-others",
    /** JSON download, opened as a link. */
    export: "/account/export",
  },
  problems: {
    list: (q?: Query) => withQuery("/problems/", q),
    one: (id: Id) => `/problems/${seg(id)}`,
    review: (id: Id, attemptId?: Id) => withQuery(`/problems/${seg(id)}/review`, { attempt_id: attemptId }),
    add: "/problems/add",
    groups: "/problems/groups",
    /** Pattern names in the user's catalogue, for the Problems page's filter. */
    patterns: (group?: string) => withQuery("/problems/patterns", { group }),
    /** A problem's page on its source site, fetched by the server. */
    sourcePage: (source: string, slug: string) => withQuery("/problems/source-page", { source, slug }),
  },
  attempts: {
    list: (problemId?: Id) => withQuery("/attempts/", { problem_id: problemId }),
    create: "/attempts/",
    one: (id: Id) => `/attempts/${seg(id)}`,
    mastery: (problemId?: Id) => withQuery("/attempts/mastery", { problem_id: problemId }),
    summary: "/attempts/summary",
    latestSolution: (problemId: Id) => withQuery("/attempts/latest-solution", { problem_id: problemId }),
    history: (problemId: Id) => withQuery("/attempts/history", { problem_id: problemId }),
    lock: (problemId: Id, today: string) => withQuery("/attempts/lock", { problem_id: problemId, today }),
  },
  /** The server-owned session clock (decision 87): GET it, PUT a phase, DELETE to reset. */
  sessionTimer: "/session-timer",
  redo: {
    list: (q?: Query) => withQuery("/redo-queue/", q),
    complete: (id: Id, today: string) => withQuery(`/redo-queue/${seg(id)}/complete`, { today }),
    /** Days as a query only for the old no-reason call; with a reason they go in the body. */
    snooze: (id: Id, days?: number) => withQuery(`/redo-queue/${seg(id)}/snooze`, { days }),
  },
  stats: {
    patterns: (group?: string) => withQuery("/stats/patterns", { group }),
    activity: (start: string, end: string, tz: string) => withQuery("/stats/activity", { start, end, tz }),
    streak: (tz: string) => withQuery("/stats/streak", { tz }),
    practiceDays: (tz: string) => withQuery("/stats/practice-days", { tz }),
    calibration: (group?: string) => withQuery("/stats/calibration", { group }),
  },
  images: {
    upload: "/images/",
    one: (id: Id) => `/images/${seg(id)}`,
  },
  motivation: {
    today: "/motivation/today",
    random: "/motivation/random",
  },
  toolbox: {
    topics: "/toolbox/topics",
    topic: (slug: string) => `/toolbox/topics/${seg(slug)}`,
    attempts: (slug: string) => `/toolbox/topics/${seg(slug)}/attempts`,
    run: (slug: string) => `/toolbox/topics/${seg(slug)}/run`,
  },
  health: "/health",
} as const;
