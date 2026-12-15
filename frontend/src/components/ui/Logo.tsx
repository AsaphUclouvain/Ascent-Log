/**
 * Ascent Log mark: the letters A and L as the two covers of a book, with its
 * pages fanned between them (drawn from the hand sketch, decision 60).
 *
 * The shapes live here once and are shared by the tile icon (LogoMark), the
 * word mark (Logo) and the page-wave loader (LogoLoader in Spinner.tsx).
 */

/** The A: a rising cover with a curved shoulder and a counter (evenodd). */
export const LETTER_A =
  "M22 88 L33.5 33 Q39.5 21 50 18 L61 88 L50.5 88 L47.8 71 L36.1 71 L32.5 88 Z M38.1 61 L46.3 61 L42.8 38.9 Z";
/** The L, with its cut top corner. */
export const LETTER_L = "M82 16 L94.5 24 L94.5 75.5 L114 75.5 L114 88 L82 88 Z";

/** The four pages between the letters, from the A side to the L side. */
export const PAGES = [
  "M56.5 15.5 Q59.8 51.0 65.5 86.5",
  "M63.3 13.6 Q65.2 50.0 69.5 86.5",
  "M70.2 13.3 Q70.6 49.9 73.5 86.5",
  "M77.0 14.7 Q76.0 50.6 77.5 86.5",
];

/** The letters' own box: 4 units of air around x 22–114, y 13–88. */
export const MARK_VIEWBOX = "18 6 100 88";

/**
 * The tile at three sizes. Small tiles draw fewer, thicker pages so the lines
 * stay apart instead of blurring into one orange block. The last page always
 * carries the accent; the others step up from faint white.
 */
const TILES = {
  small: {
    viewBox: "18 0 100 100",
    rx: 25,
    width: 6.5,
    pages: [
      { d: "M60.0 14.3 Q62.5 50.4 67.5 86.5", stroke: "rgba(255,255,255,.8)" },
      { d: "M75.0 14.2 Q74.5 50.3 76.5 86.5", stroke: "#E8590C" },
    ],
  },
  medium: {
    viewBox: "16 -2 104 104",
    rx: 26,
    width: 4.6,
    pages: [
      { d: PAGES[0], stroke: "rgba(255,255,255,.55)" },
      { d: "M66.8 13.3 Q67.9 49.9 71.5 86.5", stroke: "rgba(255,255,255,.85)" },
      { d: PAGES[3], stroke: "#E8590C" },
    ],
  },
  large: {
    viewBox: "9 -9 118 118",
    rx: 29.5,
    width: 3.2,
    pages: [
      { d: PAGES[0], stroke: "rgba(255,255,255,.5)" },
      { d: PAGES[1], stroke: "rgba(255,255,255,.72)" },
      { d: PAGES[2], stroke: "rgba(255,255,255,.92)" },
      { d: PAGES[3], stroke: "#E8590C" },
    ],
  },
} as const;

function tileFor(size: number) {
  if (size <= 20) return TILES.small;
  if (size <= 36) return TILES.medium;
  return TILES.large;
}

/** The app icon: white A and L with fanned pages on the dark ink tile. */
export function LogoMark({ size = 28, className = "" }: { size?: number; className?: string }) {
  const tile = tileFor(size);
  const [x, y, w] = tile.viewBox.split(" ").map(Number);
  return (
    <svg width={size} height={size} viewBox={tile.viewBox} className={className} aria-hidden>
      <rect x={x} y={y} width={w} height={w} rx={tile.rx} fill="#1F2328" />
      <path d={LETTER_A} fill="#fff" fillRule="evenodd" />
      <path d={LETTER_L} fill="#fff" />
      {tile.pages.map((p) => (
        <path key={p.d} d={p.d} stroke={p.stroke} strokeWidth={tile.width} strokeLinecap="round" fill="none" />
      ))}
    </svg>
  );
}

export default function Logo({ size = 28 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2">
      <LogoMark size={size} />
      <span className="font-bold text-[16px] tracking-tight text-ink">Ascent Log</span>
    </span>
  );
}
