/**
 * Snooze delay is capped by tier — the whole point is to protect focus,
 * so a weak (high-tier) problem can't be pushed off indefinitely. This was
 * a `tier === 0 || tier === 1 ? 7 : tier === 2 ? 5 : 3` ternary duplicated
 * once in the "open snooze drawer" handler and once in the card footer;
 * now it's one function both call.
 */
export function capDaysForTier(tier: number): number {
  if (tier <= 1) return 7;
  if (tier === 2) return 5;
  return 3;
}

export function capLabelForTier(tier: number): string {
  return `${capDaysForTier(tier)}d cap`;
}

export const SNOOZE_DELAY_OPTIONS = [1, 2, 3, 5, 7] as const;