export type RedoStatus = "active" | "snoozed" | "completed" | string;

export interface RedoItem {
  id: number;
  problem_id: number;
  attempt_id: number;
  problem_title: string;
  difficulty: string;
  patterns?: string[];
  due_date: string; // ISO date, yyyy-mm-dd
  status?: RedoStatus;
  snoozed_count?: number;
  tier_at_creation?: number;
  reason?: string;
  completed_at?: string | null;
  /** Clean redos (solved at T0–T1) needed before the problem is mastered. */
  mastery_required?: number | null;
  /** Clean redos already done toward that. */
  mastery_done?: number | null;
  /** Snoozes still allowed on this problem (3 in total until you log an attempt). */
  snoozes_left?: number | null;
}

export type QueueTone = "ready" | "upcoming" | "snoozed" | "completed";
export type StatusTab = "ready" | "upcoming" | "snoozed" | "completed" | "all";
export type ListFilter = "all" | "neetcode-150" | "leetcode-practice" | "sql-practice";

export interface SnoozeDraft {
  id: number;
  days: number;
  reason: string;
}