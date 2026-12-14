// Source parsers and URLs for the Add Problem page. Run: npm test
// The fixtures are real answers: LeetCode's GraphQL for two-sum and for a Premium
// problem, and DataLemur's __NEXT_DATA__ for one question, cut down to that question.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { parseLeetCode } from "../src/lib/sources/leetcode";
import { parseDataLemur } from "../src/lib/sources/datalemur";
import { canonicalProblemUrl, problemSlugFromUrl, sourceFromUrl } from "../src/lib/sources";

// The pasted-page path reads HTML with DOMParser, which browsers have and Node does not.
(globalThis as { DOMParser?: unknown }).DOMParser = new JSDOM("").window.DOMParser;

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");

test("LeetCode GraphQL answer fills every field", () => {
  const result = parseLeetCode(fixture("leetcode-two-sum.graphql.json"), "two-sum");
  assert.ok(result.ok);
  assert.equal(result.problem.title, "Two Sum");
  assert.equal(result.problem.difficulty, "Easy");
  assert.deepEqual(result.problem.tags, ["Array", "Hash Table"]);
  assert.equal(result.problem.category, null);
  assert.match(result.problem.descriptionHtml, /^<p>You are given an array of integers <code>nums<\/code>/);
});

test("LeetCode Premium problem is locked, with its public title, difficulty and tags", () => {
  const result = parseLeetCode(fixture("leetcode-meeting-rooms-ii-locked.graphql.json"), "meeting-rooms-ii");
  assert.equal(result.ok, false);
  assert.ok(!result.ok && result.reason === "locked");
  assert.equal(result.partial.title, "Meeting Rooms II");
  assert.equal(result.partial.difficulty, "Medium");
  assert.ok(result.partial.tags.includes("Heap (Priority Queue)"));
});

test("LeetCode unknown slug, garbage and a bot check are unreadable", () => {
  for (const body of ['{"data":{"question":null}}', "not json", "<html><title>Just a moment...</title></html>", ""]) {
    assert.deepEqual(parseLeetCode(body, "two-sum"), { ok: false, reason: "unreadable" });
  }
});

test("LeetCode page source: the question split over several cached queries is merged", () => {
  const nextData = {
    props: {
      pageProps: {
        dehydratedState: {
          queries: [
            { state: { data: { question: { titleSlug: "two-sum", title: "Two Sum", difficulty: "Easy", isPaidOnly: false } } } },
            { state: { data: { question: { titleSlug: "three-sum", title: "3Sum", content: "<p>wrong problem</p>" } } } },
            { state: { data: { question: { content: "<p>Given an array of integers nums and a target.</p>" } } } },
            { state: { data: { question: { topicTags: [{ name: "Array" }, { name: "Hash Table" }] } } } },
          ],
        },
      },
    },
  };
  const page = `<html><script id="__NEXT_DATA__" type="application/json">${JSON.stringify(nextData)}</script></html>`;
  const result = parseLeetCode(page, "two-sum");
  assert.ok(result.ok);
  assert.equal(result.problem.title, "Two Sum");
  assert.equal(result.problem.descriptionHtml, "<p>Given an array of integers nums and a target.</p>");
  assert.deepEqual(result.problem.tags, ["Array", "Hash Table"]);
});

test("LeetCode copied open page: statement from description_content, title from <title>", () => {
  const page = `<html><head><title>Two Sum - LeetCode</title></head><body>
    <div data-track-load="description_content"><p>Given an array of integers <code>nums</code>.</p></div></body></html>`;
  const result = parseLeetCode(page, "two-sum");
  assert.ok(result.ok);
  assert.equal(result.problem.title, "Two Sum");
  assert.equal(result.problem.descriptionHtml, "<p>Given an array of integers <code>nums</code>.</p>");
});

test("DataLemur page fills title, difficulty, category, company and statement", () => {
  const result = parseDataLemur(fixture("datalemur-sql-page-with-no-likes.html"), "sql-page-with-no-likes");
  assert.ok(result.ok);
  assert.equal(result.problem.title, "Page With No Likes");
  assert.equal(result.problem.difficulty, "Easy");
  assert.equal(result.problem.category, "SQL");
  assert.deepEqual(result.problem.tags, ["SQL", "Facebook"]);
  assert.match(result.problem.descriptionHtml, /<p>Assume you(&#39;|')re given two tables/);
});

test("DataLemur: a page with no question is unreadable", () => {
  assert.deepEqual(parseDataLemur("<html></html>"), { ok: false, reason: "unreadable" });
});

test("problem URLs: source and slug", () => {
  assert.equal(sourceFromUrl("https://leetcode.com/problems/two-sum/description/"), "leetcode");
  assert.equal(sourceFromUrl("datalemur.com/questions/sql-page-with-no-likes"), "datalemur");
  assert.equal(sourceFromUrl("https://example.com/problems/two-sum"), null);
  assert.equal(problemSlugFromUrl("leetcode", "https://leetcode.com/problems/Two-Sum/description/"), "two-sum");
  assert.equal(problemSlugFromUrl("datalemur", "https://datalemur.com/questions/sql-page-with-no-likes?x=1"), "sql-page-with-no-likes");
  // Wrong source, no problem in the path, or characters the API refuses: no slug.
  assert.equal(problemSlugFromUrl("leetcode", "https://datalemur.com/questions/x"), "");
  assert.equal(problemSlugFromUrl("leetcode", "https://leetcode.com/problemset/"), "");
  assert.equal(problemSlugFromUrl("leetcode", "https://leetcode.com/problems/two%20sum/"), "");
});

test("problem URLs: cut to the root link the site itself uses, same as the API", () => {
  const cases: [string, string][] = [
    ["https://leetcode.com/problems/two-sum/description/?envType=study-plan-v2&envId=top-interview-150", "https://leetcode.com/problems/two-sum/"],
    ["leetcode.com/problems/Two-Sum", "https://leetcode.com/problems/two-sum/"],
    ["https://leetcode.com/problems/two-sum/solutions/1234/python-hash-map/#comments", "https://leetcode.com/problems/two-sum/"],
    ["https://www.leetcode.com/problems/two-sum/editorial/", "https://leetcode.com/problems/two-sum/"],
    ["https://datalemur.com/questions/sql-page-with-no-likes/", "https://datalemur.com/questions/sql-page-with-no-likes"],
    ["datalemur.com/questions/sql-page-with-no-likes?tab=solution#x", "https://datalemur.com/questions/sql-page-with-no-likes"],
  ];
  for (const [raw, root] of cases) assert.equal(canonicalProblemUrl(raw), root, raw);
  for (const raw of ["https://leetcode.com/problemset/", "https://leetcode.com/problems/", "https://leetcode.com/two-sum/description/",
    "https://datalemur.com/questions", "https://example.com/problems/two-sum/", "not a url", ""]) {
    assert.equal(canonicalProblemUrl(raw), null, raw);
  }
});
