/**
 * What a source parser reads out of a fetched or pasted page. Every source's parser
 * (./leetcode.ts, ./datalemur.ts) returns this shape, so the Add Problem page fills its
 * fields the same way for every source.
 */
export type ParsedProblem = {
  title: string;
  /** "Easy" | "Medium" | "Hard", or null when the page did not say. */
  difficulty: string | null;
  tags: string[];
  /** DataLemur's category ("SQL", "Python", ...); null for other sources. */
  category: string | null;
  /** The statement as HTML, ready for the problem layout. */
  descriptionHtml: string;
};

export type ParseResult =
  | { ok: true; problem: ParsedProblem }
  /** The problem exists but its statement is locked (LeetCode Premium). What the page
   * did show (title, difficulty, tags) comes along so only the statement is missing. */
  | { ok: false; reason: "locked"; partial: Omit<ParsedProblem, "descriptionHtml"> }
  /** No problem in the text: not a problem page, a bot check, or a page the site changed. */
  | { ok: false; reason: "unreadable" };

export const DIFFICULTY_NAMES: Record<string, string> = { easy: "Easy", medium: "Medium", hard: "Hard" };

export function normalizeDifficulty(value: unknown): string | null {
  return typeof value === "string" ? DIFFICULTY_NAMES[value.trim().toLowerCase()] ?? null : null;
}

export type Json = Record<string, unknown>;

export function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

const NEXT_DATA_RE = /<script[^>]*id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i;

/** The JSON in a Next.js page's <script id="__NEXT_DATA__">, or null. LeetCode and
 * DataLemur are both Next.js sites, so both parsers read their pages through this. */
export function readNextData(html: string): unknown | null {
  const match = NEXT_DATA_RE.exec(html);
  if (!match) return null;
  try {
    return JSON.parse(match[1]);
  } catch {
    return null;
  }
}

/** The `data` objects of a Next.js page's react-query cache
 * (props.pageProps.dehydratedState.queries[n].state.data). */
export function dehydratedQueryData(nextData: unknown): Json[] {
  if (!isObject(nextData)) return [];
  const props = isObject(nextData.props) ? nextData.props : null;
  const pageProps = props && isObject(props.pageProps) ? props.pageProps : null;
  const state = pageProps && isObject(pageProps.dehydratedState) ? pageProps.dehydratedState : null;
  const queries = state && Array.isArray(state.queries) ? state.queries : [];
  const out: Json[] = [];
  for (const query of queries) {
    const data = isObject(query) && isObject(query.state) ? query.state.data : null;
    if (isObject(data)) out.push(data);
  }
  return out;
}
