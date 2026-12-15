import { copyItems, type Sketch } from "@/lib/sketch";

/** How far each paste lands from the last one, so pasted copies never hide each other. */
export const PASTE_STEP = 24;

/**
 * The sketch's own clipboard: what was copied, kept for this page (so a part copied from one
 * sketch can be pasted into the next), and how many times it was pasted since.
 */
let copied: Sketch | null = null;
let pastes = 0;

export function copyToClipboard(sketch: Sketch, ids: string[]): boolean {
  const part = copyItems(sketch, ids);
  if (part.shapes.length === 0 && part.edges.length === 0) return false;
  copied = part;
  pastes = 0;
  return true;
}

/** The copied part and the offset for this paste, or null when nothing was copied. */
export function nextPaste(): { part: Sketch; offset: number } | null {
  if (!copied) return null;
  pastes += 1;
  return { part: copied, offset: PASTE_STEP * pastes };
}

export function hasClipboard(): boolean {
  return copied !== null;
}
