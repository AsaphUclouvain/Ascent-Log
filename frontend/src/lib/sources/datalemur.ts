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
import {
  dehydratedQueryData,
  isObject,
  normalizeDifficulty,
  readNextData,
  text,
  type Json,
  type ParseResult,
} from "./problem";

/** Find the question object in the page's __NEXT_DATA__ JSON. */
function findQuestion(nextData: unknown, wantedSlug?: string): Json | null {
  const candidates = dehydratedQueryData(nextData).filter((d) => text(d.title) && typeof d.description === "string");
  const props = isObject(nextData) && isObject(nextData.props) ? nextData.props : null;
  const pageProps = props && isObject(props.pageProps) ? props.pageProps : null;
  if (pageProps && isObject(pageProps.question)) candidates.push(pageProps.question);
  if (!candidates.length) return null;
  return candidates.find((c) => wantedSlug && c.slug === wantedSlug) ?? candidates[0];
}

/**
 * Parse a DataLemur question page. "unreadable" when the HTML holds no question (not a
 * DataLemur page, a sign-in wall, or a page DataLemur changed).
 */
export function parseDataLemur(html: string, wantedSlug?: string): ParseResult {
  const q = findQuestion(readNextData(html), wantedSlug);
  const title = q ? text(q.title) : null;
  const descriptionMarkdown = q && typeof q.description === "string" ? q.description.trim() : "";
  if (!q || !title || !descriptionMarkdown) return { ok: false, reason: "unreadable" };

  const category = text(q.category);
  const company = text(q.companyName) ?? text(q.company);
  return {
    ok: true,
    problem: {
      title,
      difficulty: normalizeDifficulty(q.difficulty),
      // Tags for the problem: the category and the company.
      tags: [category, company].filter((t): t is string => Boolean(t)),
      category,
      descriptionHtml: parseMarkdown(descriptionMarkdown),
    },
  };
}
