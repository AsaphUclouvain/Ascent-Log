/**
 * LeetCode parser for the Add Problem page. It reads three kinds of text, in this order:
 *
 * 1. The API's fetch: LeetCode's GraphQL answer, `{"data": {"question": {...}}}`.
 * 2. A pasted page source (View Source, copy all): a Next.js page whose __NEXT_DATA__
 *    cache holds the question split over several queries (title, content, tags), so
 *    every `question` object in it is merged.
 * 3. A pasted copy of the open page (DevTools, copy the <html> element): the statement
 *    sits in <div data-track-load="description_content">, the title in <title>.
 *
 * Premium problems answer with `isPaidOnly: true` and no content unless the user is
 * signed in with Premium: that is reported as "locked", with the title, difficulty and
 * tags that are public.
 */
import {
  dehydratedQueryData,
  isObject,
  normalizeDifficulty,
  readNextData,
  text,
  type Json,
  type ParseResult,
} from "./problem";

function tagNames(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((t) => (isObject(t) ? text(t.name) : null)).filter((t): t is string => Boolean(t));
}

/** Every `question` object in a GraphQL answer or a page's query cache, merged into one.
 * When the page holds several questions (e.g. "similar questions"), only the ones
 * with the wanted slug, or with no slug, are merged. */
function mergedQuestion(sources: unknown[], wantedSlug?: string): Json | null {
  const merged: Json = {};
  let found = false;
  for (const source of sources) {
    const data = isObject(source) && isObject(source.data) ? source.data : source;
    const question = isObject(data) ? data.question : null;
    if (!isObject(question)) continue;
    const slug = text(question.titleSlug);
    if (wantedSlug && slug && slug !== wantedSlug) continue;
    for (const [key, value] of Object.entries(question)) {
      if (value !== null && value !== undefined && merged[key] === undefined) merged[key] = value;
    }
    found = true;
  }
  return found ? merged : null;
}

/** A copy of the open LeetCode page (DevTools): statement and title from the HTML. */
function fromRenderedPage(html: string): Json | null {
  if (typeof DOMParser === "undefined" || !/description_content/.test(html)) return null;
  const doc = new DOMParser().parseFromString(html, "text/html");
  const content = doc.querySelector('[data-track-load="description_content"]');
  if (!content || !content.textContent?.trim()) return null;
  // <title>Two Sum - LeetCode</title>
  const title = (doc.title || "").replace(/\s*-\s*LeetCode\s*$/i, "").trim();
  return { title, content: content.innerHTML };
}

export function parseLeetCode(body: string, wantedSlug?: string): ParseResult {
  let question: Json | null = null;
  const trimmed = body.trim();
  if (trimmed.startsWith("{")) {
    try {
      question = mergedQuestion([JSON.parse(trimmed)], wantedSlug);
    } catch {
      question = null;
    }
  }
  if (!question) {
    const nextData = readNextData(body);
    if (nextData) question = mergedQuestion(dehydratedQueryData(nextData), wantedSlug);
  }
  if (!question || !text(question.content)) {
    const rendered = fromRenderedPage(body);
    if (rendered) question = { ...(question ?? {}), ...rendered, title: text(rendered.title) ?? question?.title };
  }
  if (!question) return { ok: false, reason: "unreadable" };

  const title = text(question.title);
  const partial = {
    title: title ?? "",
    difficulty: normalizeDifficulty(question.difficulty),
    tags: tagNames(question.topicTags),
    category: null,
  };
  const content = text(question.content);
  if (!content) {
    return question.isPaidOnly === true && title ? { ok: false, reason: "locked", partial } : { ok: false, reason: "unreadable" };
  }
  // A copied page with no <title> still gives the statement; the user types the title.
  return { ok: true, problem: { ...partial, descriptionHtml: content } };
}
