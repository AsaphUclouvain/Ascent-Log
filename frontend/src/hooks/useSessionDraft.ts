"use client";
import { SESSION_DRAFT_KEY } from "@/lib/localData";
import { useCallback, useEffect, useRef, useState } from "react";
import type { CodeLink } from "@/lib/codeLinks";
import type { SolutionBase } from "@/lib/solutionVersions";

/** The session tab: "all" or a group slug ("neetcode-150", "blind-75", ...). Never a source. */
export type SessionMode = string;
export type SessionPhase = "idle" | "intake" | "solve";
export type SessionOutcome = "solved" | "unresolved" | "gave_up";
export type ThoughtNote = { timestamp: string; note: string };

export interface SessionDraft {
  selectedId: number | null;
  query: string;
  mode: SessionMode;
  confidence: number;
  intakeInput: string;
  intakeOutput: string;
  intakeConstraints: string;
  intakeExamples: string;
  phase: SessionPhase;
  intakeSec: number;
  solveSec: number;
  thinkingLog: ThoughtNote[];
  brute: string;
  optimized: string;
  code: string;
  /** Walkthrough links from `optimized` spans to `code` lines; sent with the attempt. */
  codeLinks: CodeLink[];
  /** The saved version the editors started from (lib/solutionVersions.ts); null when written from scratch. */
  base: SolutionBase | null;
  /** The problem whose starting version is settled, so a reload or "Start blank" isn't undone. */
  settledFor: number | null;
  tier: number;
  outcome: SessionOutcome;
  debugCount: number;
  showDebugPrompt: boolean;
}

const DRAFT_VERSION = 1;
export const DRAFT_KEY = SESSION_DRAFT_KEY;

export const DEFAULT_DRAFT: SessionDraft = {
  selectedId: null,
  query: "",
  mode: "neetcode-150",
  confidence: 3,
  intakeInput: "",
  intakeOutput: "",
  intakeConstraints: "",
  intakeExamples: "",
  phase: "idle",
  intakeSec: 0,
  solveSec: 0,
  thinkingLog: [],
  brute: "",
  optimized: "",
  code: "",
  codeLinks: [],
  base: null,
  settledFor: null,
  tier: 0,
  outcome: "solved",
  debugCount: 0,
  showDebugPrompt: false,
};

function readDraft(): SessionDraft | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.v !== DRAFT_VERSION) return null;
    const { v, updatedAt, ...rest } = parsed;
    const draft = { ...DEFAULT_DRAFT, ...rest };
    return { ...draft, mode: normalizeMode(draft.mode) ?? DEFAULT_DRAFT.mode };
  } catch {
    return null;
  }
}

// Tab names from before groups, in saved drafts and old links.
const MODE_ALIASES: Record<string, SessionMode> = {
  neetcode: "neetcode-150",
  neetcode_learning: "neetcode-150",
  learning: "neetcode-150",
  daily: "all",
  daily_recognition: "all",
  "leetcode-practice": "all",
  sql: "all-sql",
  sql_practice: "all-sql",
  "sql-practice": "all-sql",
  blind: "blind-75",
  manual: "manual-entries",
};

/** A tab value from a link or a saved draft: a known alias is mapped, anything shaped like a
 * slug is kept (the page falls back to "All" when no group has that slug). */
export function normalizeMode(raw: unknown): SessionMode | undefined {
  if (typeof raw !== "string") return undefined;
  const value = raw.trim().toLowerCase();
  if (!value) return undefined;
  if (MODE_ALIASES[value]) return MODE_ALIASES[value];
  return /^[a-z0-9-]+$/.test(value) ? value : undefined;
}

/** What a link to /session can preset. Read once, on mount. */
export interface DraftUrlOverrides {
  /** Raw ?problem= / ?problem_id= / ?slug= / ?id= value. */
  problem?: string;
  mode?: SessionMode;
  confidence?: number;
}

export function readDraftUrlOverrides(params: URLSearchParams | { get(name: string): string | null }): DraftUrlOverrides {
  const problem = (params.get("problem") || params.get("problem_id") || params.get("slug") || params.get("id") || "").trim();
  const mode = normalizeMode(params.get("group") || params.get("mode"));
  const conf = Number(params.get("confidence"));
  return {
    problem: problem || undefined,
    mode,
    confidence: Number.isInteger(conf) && conf >= 1 && conf <= 5 ? conf : undefined,
  };
}

/**
 * Query parameters win over the stored draft. A stored draft that belongs to
 * another problem is erased (its notes and timers would otherwise load under
 * the wrong problem). A stored draft for the same problem is kept, with the
 * URL's mode/confidence applied on top.
 */
export function mergeDraftWithUrl(stored: SessionDraft | null, url: DraftUrlOverrides): { draft: SessionDraft; discarded: boolean } {
  const hasUrl = Boolean(url.problem || url.mode || url.confidence);
  if (!hasUrl) return { draft: stored ?? DEFAULT_DRAFT, discarded: false };

  const urlId = url.problem && /^\d+$/.test(url.problem) ? Number(url.problem) : null;
  const sameProblem = Boolean(stored && urlId !== null && stored.selectedId === urlId);
  const conflicts = Boolean(stored) && (url.problem ? !sameProblem : Boolean(url.mode && url.mode !== stored!.mode));

  const base = stored && !conflicts ? stored : { ...DEFAULT_DRAFT };
  return {
    draft: {
      ...base,
      selectedId: url.problem ? urlId : base.selectedId,
      mode: url.mode ?? base.mode,
      confidence: url.confidence ?? base.confidence,
    },
    discarded: conflicts,
  };
}

const PRISTINE = JSON.stringify(DEFAULT_DRAFT);

function writeDraft(draft: SessionDraft) {
  try {
    // An empty draft is not saved: after a submit (or reset) storage stays clean.
    if (JSON.stringify(draft) === PRISTINE) {
      window.localStorage.removeItem(DRAFT_KEY);
      return;
    }
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ v: DRAFT_VERSION, updatedAt: Date.now(), ...draft }));
  } catch {}
}

/**
 * Owns the "nothing the user types is ever lost" contract for the session page:
 *  - hydrates once from localStorage on mount (client-only, so it never
 *    disagrees with the server-rendered shell)
 *  - debounced save (400ms) on any field change
 *  - a 2s floor while a timer is running, so a crash mid-solve costs at
 *    most a couple of seconds instead of waiting on the debounce
 *  - flushes synchronously on tab close and when the page unmounts
 *
 * Everything the old Session component did by hand (four `useEffect`s,
 * five different field lists kept in sync by copy-paste) collapses into
 * one `patch()` call site per field.
 */
export function useSessionDraft(urlOverrides?: DraftUrlOverrides) {
  const [draft, setDraft] = useState<SessionDraft>(DEFAULT_DRAFT);
  const [hydrated, setHydrated] = useState(false);
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draftRef = useRef(draft);
  draftRef.current = draft;

  const urlRef = useRef(urlOverrides);

  useEffect(() => {
    const { draft: initial, discarded } = mergeDraftWithUrl(readDraft(), urlRef.current ?? {});
    if (discarded) {
      try {
        window.localStorage.removeItem(DRAFT_KEY);
      } catch {}
    }
    setDraft(initial);
    if (discarded) writeDraft(initial);
    setHydrated(true);
  }, []);

  const patch = useCallback(
    (partial: Partial<SessionDraft> | ((d: SessionDraft) => Partial<SessionDraft>)) => {
      setDraft((prev) => ({ ...prev, ...(typeof partial === "function" ? partial(prev) : partial) }));
    },
    []
  );

  useEffect(() => {
    if (!hydrated) return;
    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    saveTimeoutRef.current = setTimeout(() => writeDraft(draft), 400);
    return () => {
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    };
  }, [draft, hydrated]);

  useEffect(() => {
    if (!hydrated || draft.phase === "idle") return;
    const id = setInterval(() => writeDraft(draftRef.current), 2000);
    return () => clearInterval(id);
  }, [hydrated, draft.phase]);

  useEffect(() => {
    if (!hydrated) return;
    const flush = () => writeDraft(draftRef.current);
    window.addEventListener("beforeunload", flush);
    return () => {
      window.removeEventListener("beforeunload", flush);
      // Leaving for another page in the app (the walkthrough and back) unmounts
      // this hook before the debounced save runs: save now so nothing is lost.
      flush();
    };
  }, [hydrated]);

  const clearDraft = useCallback(() => {
    try {
      window.localStorage.removeItem(DRAFT_KEY);
    } catch {}
    draftRef.current = DEFAULT_DRAFT; // so a flush before the next render can't write the old draft back
    setDraft(DEFAULT_DRAFT);
  }, []);

  return { draft, patch, hydrated, clearDraft };
}
