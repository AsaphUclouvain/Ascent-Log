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
  /** The problem's mastery weight (0–100); mastered at 80. */
  mastery_weight?: number | null;
  /** Whether the problem is mastered now: a weight of 80 alone is not mastery. */
  mastered?: boolean | null;
  /** Snoozes still allowed on this problem (3 in total until you log an attempt). */
  snoozes_left?: number | null;
}

export type QueueTone = "ready" | "upcoming" | "snoozed" | "completed";
export type StatusTab = "ready" | "upcoming" | "snoozed" | "completed" | "all";
/** "all" or a group slug. */
export type GroupFilter = string;

export interface SnoozeDraft {
  id: number;
  days: number;
  reason: string;
}