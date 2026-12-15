/**
 * A list inside a section (a card on a page that has other things on it) scrolls
 * inside that section once it is taller than this, so a long list never stretches
 * the page or the row it shares with other cards. The cap follows the device:
 * about 7 rows on a phone, 8 on a tablet, 10 on a desktop, and never more than
 * 60% of the screen height. Full-page lists (Problems, Redo queue) do not use it:
 * there the page itself scrolls (docs/DECISIONS.md, D91).
 *
 * `relative` makes the box the containing block of anything absolute inside it,
 * such as the rows' `sr-only` labels: without it those escape the clip and still
 * stretch the page by the list's full height.
 */
export const SECTION_SCROLL =
  "relative scroll-thin overflow-y-auto max-h-[min(60svh,20rem)] sm:max-h-[min(60svh,24rem)] lg:max-h-[min(60svh,28rem)]";
