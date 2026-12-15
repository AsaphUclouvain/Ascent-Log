/**
 * The site's paths, in one place. The marketing site (app/(marketing)) and the
 * app (app/(app)) share no pages; they meet only through these links. The
 * middleware imports this file too, so keep it free of browser-only code.
 */
export const ROUTES = {
  /** The product homepage: public, part of the marketing site. */
  home: "/",
  /** Where the app starts once signed in ("Open app"). */
  app: "/logbook",
  login: "/login",
  register: "/register",
  session: "/session",
  redo: "/redo",
  problems: "/problems",
  addProblem: "/problems/add",
  manualEntry: "/manual-entry",
  patterns: "/patterns",
  calibration: "/calibration",
  settings: "/settings",
  /** The walkthrough of the session in progress. */
  walkthrough: "/walkthrough",
} as const;

type Id = number | string;
const withQuery = (path: string, q: Record<string, Id | undefined>) => {
  const qs = Object.entries(q).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join("&");
  return qs ? `${path}?${qs}` : path;
};
/** A problem's review page, optionally opened on one attempt. */
export const problemReviewPath = (id: Id, attemptId?: Id) => withQuery(`${ROUTES.problems}/${id}/review`, { attempt_id: attemptId });
/** A logged attempt's walkthrough: its optimized explanation linked to its code. */
export const problemWalkthroughPath = (id: Id, attemptId?: Id) => withQuery(`${ROUTES.problems}/${id}/walkthrough`, { attempt_id: attemptId });
/** The Problems list, optionally with one problem's details open. */
export const problemsPath = (problemId?: Id) => withQuery(ROUTES.problems, { problem: problemId });
/** A new session, on one problem or one group. */
export const sessionPath = (opts: { problem?: Id; group?: string } = {}) => withQuery(ROUTES.session, opts);
/** The sign-in page, coming back to `next` afterwards. */
export const loginPath = (next?: string) => withQuery(ROUTES.login, { next });

/** Marketing pages: public, each matched exactly ("/" must not match every path). */
export const MARKETING_PATHS: readonly string[] = [ROUTES.home];
/** The app's sign-in pages: public, matched with their sub-paths. */
export const AUTH_PATHS: readonly string[] = [ROUTES.login, ROUTES.register];

export function isMarketingPath(path: string | null | undefined): boolean {
  return !!path && MARKETING_PATHS.includes(path);
}

export function isPublicPath(path: string | null | undefined): boolean {
  return isMarketingPath(path) || (!!path && AUTH_PATHS.some((p) => path === p || path.startsWith(`${p}/`)));
}

/** Only same-site paths are allowed as a post-login destination; anything else opens the app. */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return ROUTES.app;
  if (isPublicPath(next.split("?")[0])) return ROUTES.app;
  return next;
}
