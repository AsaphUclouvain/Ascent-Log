/**
 * Problem sources: the site a problem comes from. The user picks one on the Add Problem
 * page and that is the only place sources appear: they are never session tabs or
 * filters (those are groups). The API holds the same list in app/core/sources.py.
 *
 * To add a source (HackerRank, ...): add it here and in app/core/sources.py, and give
 * it a parser like ./datalemur.ts when its pages can be read.
 */
import type { Problem, SourceSlug } from "@/lib/api";

export type SourceInfo = {
  slug: SourceSlug;
  name: string;
  host: string;
  /** Example URL shown in the URL field. */
  example: string;
  /** True when the Add Problem page can fetch and parse the problem page for the user. */
  canFetch: boolean;
};

export const SOURCES: SourceInfo[] = [
  { slug: "leetcode", name: "LeetCode", host: "leetcode.com", example: "https://leetcode.com/problems/two-sum/", canFetch: false },
  { slug: "datalemur", name: "DataLemur", host: "datalemur.com", example: "https://datalemur.com/questions/sql-page-with-no-likes", canFetch: true },
];

export const SOURCE_NAMES: Record<string, string> = Object.fromEntries(SOURCES.map((s) => [s.slug, s.name]));

/** Which source a URL belongs to, or null for any other site. */
export function sourceFromUrl(url: string): SourceSlug | null {
  try {
    const host = new URL(url.includes("://") ? url.trim() : `https://${url.trim()}`).hostname.toLowerCase();
    const hit = SOURCES.find((s) => host === s.host || host.endsWith(`.${s.host}`));
    return hit ? hit.slug : null;
  } catch {
    return null;
  }
}

/** The problem's page on its source, named after the source ("DataLemur ↗"). */
export function sourceLink(p: Pick<Problem, "source" | "source_url" | "leetcode_url">): { url: string; name: string } | null {
  const url = p.source_url || p.leetcode_url;
  if (!url) return null;
  return { url, name: SOURCE_NAMES[p.source ?? sourceFromUrl(url) ?? ""] ?? "Source" };
}
