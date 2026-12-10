/**
 * DataLemur parser for the Add Problem page.
 *
 * A DataLemur question page is a Next.js page: the question itself sits in the page's
 * HTML as JSON, in <script id="__NEXT_DATA__">, under
 * props.pageProps.dehydratedState.queries[n].state.data. That object carries the title,
 * difficulty, category ("SQL", "Python", ...), company and the statement as Markdown.
 *
 * The page HTML reaches this parser either from the API (which fetches the page) or
 * pasted by the user (View Source, copy all). Either way, this is the one parser.
 */
import { parseMarkdown } from "@/lib/markdown";

export type DataLemurQuestion = {
  slug: string;
  title: string;
  difficulty: string | null;
  /** DataLemur's own category: "SQL", "Python", "Statistics", ... */
  category: string | null;
  company: string | null;
  /** The statement as DataLemur writes it (Markdown). */
  descriptionMarkdown: string;
  /** The statement as HTML, ready for the problem layout. */
  descriptionHtml: string;
  /** Tags for the problem: the category and the company. */
  tags: string[];
};

const NEXT_DATA_RE = /<script[^>]*id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i;
const DIFFICULTIES: Record<string, string> = { easy: "Easy", medium: "Medium", hard: "Hard" };

type Json = Record<string, unknown>;

function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/** True when the text looks like a whole DataLemur page rather than a pasted statement. */
export function looksLikeDataLemurPage(html: string): boolean {
  return NEXT_DATA_RE.test(html);
}

/** Find the question object in the page's __NEXT_DATA__ JSON. */
function findQuestion(nextData: unknown, wantedSlug?: string): Json | null {
  if (!isObject(nextData)) return null;
  const props = isObject(nextData.props) ? nextData.props : null;
  const pageProps = props && isObject(props.pageProps) ? props.pageProps : null;
  const state = pageProps && isObject(pageProps.dehydratedState) ? pageProps.dehydratedState : null;
  const queries = state && Array.isArray(state.queries) ? state.queries : [];
  const candidates: Json[] = [];
  for (const query of queries) {
    const data = isObject(query) && isObject(query.state) ? query.state.data : null;
    if (isObject(data) && text(data.title) && typeof data.description === "string") candidates.push(data);
  }
  if (isObject(pageProps?.question)) candidates.push(pageProps.question as Json);
  if (!candidates.length) return null;
  return candidates.find((c) => wantedSlug && c.slug === wantedSlug) ?? candidates[0];
}

/**
 * Parse a DataLemur question page. Returns null when the HTML holds no question
 * (not a DataLemur page, a sign-in wall, or a page DataLemur changed).
 */
export function parseDataLemurPage(html: string, wantedSlug?: string): DataLemurQuestion | null {
  const match = NEXT_DATA_RE.exec(html);
  if (!match) return null;
  let nextData: unknown;
  try {
    nextData = JSON.parse(match[1]);
  } catch {
    return null;
  }
  const q = findQuestion(nextData, wantedSlug);
  if (!q) return null;

  const title = text(q.title);
  const descriptionMarkdown = typeof q.description === "string" ? q.description.trim() : "";
  if (!title || !descriptionMarkdown) return null;

  const category = text(q.category);
  const company = text(q.companyName) ?? text(q.company);
  const difficulty = DIFFICULTIES[(text(q.difficulty) ?? "").toLowerCase()] ?? null;
  const tags = [category, company].filter((t): t is string => Boolean(t));

  return {
    slug: text(q.slug) ?? wantedSlug ?? "",
    title,
    difficulty,
    category,
    company,
    descriptionMarkdown,
    descriptionHtml: parseMarkdown(descriptionMarkdown),
    tags,
  };
}

/** The question's slug in a DataLemur URL, or "" when the URL is not a DataLemur question. */
export function dataLemurSlugFromUrl(url: string): string {
  try {
    const parsed = new URL(url.includes("://") ? url.trim() : `https://${url.trim()}`);
    const host = parsed.hostname.toLowerCase();
    if (host !== "datalemur.com" && !host.endsWith(".datalemur.com")) return "";
    const parts = parsed.pathname.split("/").filter(Boolean);
    const at = parts.indexOf("questions");
    return at >= 0 && parts[at + 1] ? parts[at + 1].toLowerCase() : "";
  } catch {
    return "";
  }
}
