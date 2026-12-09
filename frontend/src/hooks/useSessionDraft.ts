"use client";
import { useCallback, useEffect, useRef, useState } from "react";

export type SessionMode = "neetcode_learning" | "daily_recognition" | "sql_practice";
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
  tier: number;
  outcome: SessionOutcome;
  debugCount: number;
  showDebugPrompt: boolean;
}

const DRAFT_VERSION = 1;
export const DRAFT_KEY = "ascent.session.draft.v1";

export const DEFAULT_DRAFT: SessionDraft = {
  selectedId: null,
  query: "",
  mode: "neetcode_learning",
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
    return { ...DEFAULT_DRAFT, ...rest };
  } catch {
    return null;
  }
}

function writeDraft(draft: SessionDraft) {
  try {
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
 *  - flushes synchronously on tab close
 *
 * Everything the old Session component did by hand (four `useEffect`s,
 * five different field lists kept in sync by copy-paste) collapses into
 * one `patch()` call site per field.
 */
export function useSessionDraft() {
  const [draft, setDraft] = useState<SessionDraft>(DEFAULT_DRAFT);
  const [hydrated, setHydrated] = useState(false);
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draftRef = useRef(draft);
  draftRef.current = draft;

  useEffect(() => {
    const existing = readDraft();
    if (existing) setDraft(existing);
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
    const flush = () => writeDraft(draftRef.current);
    window.addEventListener("beforeunload", flush);
    return () => window.removeEventListener("beforeunload", flush);
  }, []);

  const clearDraft = useCallback(() => {
    try {
      window.localStorage.removeItem(DRAFT_KEY);
    } catch {}
    setDraft(DEFAULT_DRAFT);
  }, []);

  return { draft, patch, hydrated, clearDraft };
}
