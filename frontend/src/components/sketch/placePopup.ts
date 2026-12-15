/** Room a popup keeps from the screen's edges, and from the control that opened it. */
export const POPUP_EDGE = 8;
export const POPUP_GAP = 6;

type Box = { left: number; top: number; width: number; height: number };

/**
 * Where a popup goes for the control that opened it: centred under it, moved sideways to stay
 * on screen, and above it when there is no room below. Pure, so the tests need no browser.
 */
export function placePopup(anchor: Box, popup: { width: number; height: number }, vw: number, vh: number): { left: number; top: number } {
  const centred = anchor.left + anchor.width / 2 - popup.width / 2;
  const left = Math.max(POPUP_EDGE, Math.min(centred, vw - popup.width - POPUP_EDGE));
  const below = anchor.top + anchor.height + POPUP_GAP;
  const top = below + popup.height <= vh - POPUP_EDGE ? below : Math.max(POPUP_EDGE, anchor.top - POPUP_GAP - popup.height);
  return { left, top };
}
