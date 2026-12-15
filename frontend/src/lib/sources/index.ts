/**
 * Problem sources: the site a problem comes from. The user picks one on the Add Problem
 * page and that is the only place sources appear: they are never session tabs or
 * filters (those are groups). The API holds the same list in app/core/sources.py.
 *
 * Every source can be fetched: the API fetches the problem (app/services/source_fetch.py)
 * and the source's parser here reads the answer. The same parser reads a page the user
 * pastes when a fetch fails.
 *
 * To add a source (HackerRank, ...): add it here, in app/core/sources.py and in
 * app/services/source_fetch.py, and give it a parser like ./leetcode.ts.
 */
import type { Problem, SourceSlug } from "@/lib/api";
import { parseDataLemur } from "./datalemur";
import { parseLeetCode } from "./leetcode";
import type { ParseResult } from "./problem";

export type { ParsedProblem, ParseResult } from "./problem";

export type SourceInfo = {
  slug: SourceSlug;
  name: string;
  host: string;
  /** Example URL shown in the URL field. */
  example: string;
  /** The path segment before the problem's slug: /problems/two-sum, /questions/... */
  pathMarker: string;
  /** Reads the API's fetch answer, or a page the user pasted. */
  parse: (body: string, wantedSlug?: string) => ParseResult;
};

export const SOURCES: SourceInfo[] = [
  { slug: "leetcode", name: "LeetCode", host: "leetcode.com", example: "https://leetcode.com/problems/two-sum/", pathMarker: "problems", parse: parseLeetCode },
  { slug: "datalemur", name: "DataLemur", host: "datalemur.com", example: "https://datalemur.com/questions/sql-page-with-no-likes", pathMarker: "questions", parse: parseDataLemur },
];

export const SOURCE_NAMES: Record<string, string> = Object.fromEntries(SOURCES.map((s) => [s.slug, s.name]));

function parseUrl(url: string): URL | null {
  try {
    return new URL(url.includes("://") ? url.trim() : `https://${url.trim()}`);
  } catch {
    return null;
  }
}

/** Which source a URL belongs to, or null for any other site. */
export function sourceFromUrl(url: string): SourceSlug | null {
  const host = parseUrl(url)?.hostname.toLowerCase() ?? "";
  const hit = SOURCES.find((s) => host === s.host || host.endsWith(`.${s.host}`));
  return hit ? hit.slug : null;
}

/** A problem's name in its URL. The API's copy is PROBLEM_SLUG in app/core/sources.py. */
const PROBLEM_SLUG = /^[a-z0-9-]{1,120}$/;

/** The problem's slug in a URL of that source ("two-sum" for
 * ".../problems/two-sum/description/?envType=..."), or "" when the URL is not one of its
 * problems. Only the segment right after the source's marker counts. */
export function problemSlugFromUrl(source: SourceSlug, url: string): string {
  const info = SOURCES.find((s) => s.slug === source);
  const parsed = parseUrl(url);
  if (!info || !parsed || sourceFromUrl(url) !== source) return "";
  const parts = parsed.pathname.split("/").filter(Boolean);
  const at = parts.indexOf(info.pathMarker);
  const slug = at >= 0 ? (parts[at + 1] ?? "").toLowerCase() : "";
  return PROBLEM_SLUG.test(slug) ? slug : "";
}

/** A problem's root link, the form its own site links to: LeetCode keeps a trailing
 * slash, DataLemur has none. Same as canonical_url in app/core/sources.py. */
export function canonicalUrl(source: SourceSlug, slug: string): string {
  return source === "leetcode" ? `https://leetcode.com/problems/${slug}/` : `https://datalemur.com/questions/${slug}`;
}

/** The root link for any link to a problem page (/description, /solutions/..., queries
 * and fragments dropped), or null when it is not one. */
export function canonicalProblemUrl(url: string): string | null {
  const source = sourceFromUrl(url);
  const slug = source ? problemSlugFromUrl(source, url) : "";
  return source && slug ? canonicalUrl(source, slug) : null;
}

/** The problem's page on its source, named after the source ("DataLemur ↗"). */
export function sourceLink(p: Pick<Problem, "source" | "source_url" | "leetcode_url">): { url: string; name: string } | null {
  const url = p.source_url || p.leetcode_url;
  if (!url) return null;
  return { url, name: SOURCE_NAMES[p.source ?? sourceFromUrl(url) ?? ""] ?? "Source" };
}

/** The language an attempt's code is written in: SQL for SQL problems, else Python. */
export function codeLanguage(p?: Pick<Problem, "groups"> | null): "sql" | "python" {
  return p?.groups?.includes("all-sql") ? "sql" : "python";
}
