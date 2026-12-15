/**
 * What Ascent Log keeps in this browser's localStorage, grouped the way
 * Settings → This browser shows it. Logged attempts live on the server; these
 * are only unsaved drafts and layout. The theme choice is left alone here.
 */
import { SKETCH_DRAFT_KEY } from "./sketch";

export const SESSION_DRAFT_KEY = "ascent.session.draft.v1";
export const ADD_PROBLEM_DRAFT_KEY = "ascent.add-problem.draft.v2";
/** Every remembered pane layout (ResizablePanelGroup) starts with this. */
export const PANELS_KEY_PREFIX = "ascent.panels.";

export type LocalGroup = "drafts" | "layout";

const DRAFT_KEYS = [SESSION_DRAFT_KEY, ADD_PROBLEM_DRAFT_KEY, SKETCH_DRAFT_KEY];

/** The keys of one group among `keys` (the storage's current keys). */
export function keysInGroup(group: LocalGroup, keys: string[]): string[] {
  return group === "drafts" ? keys.filter((k) => DRAFT_KEYS.includes(k)) : keys.filter((k) => k.startsWith(PANELS_KEY_PREFIX));
}

function storageKeys(): string[] {
  try {
    return Array.from({ length: window.localStorage.length }, (_, i) => window.localStorage.key(i)).filter(
      (k): k is string => !!k,
    );
  } catch {
    return [];
  }
}

export function countLocal(group: LocalGroup): number {
  return keysInGroup(group, storageKeys()).length;
}

export function clearLocal(group: LocalGroup): void {
  try {
    for (const k of keysInGroup(group, storageKeys())) window.localStorage.removeItem(k);
  } catch {
    /* storage blocked: nothing was kept either */
  }
}
