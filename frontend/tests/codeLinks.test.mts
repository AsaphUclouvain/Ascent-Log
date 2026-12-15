import { test } from "node:test";
import assert from "node:assert/strict";
import { describeLines, overlappingLink, reanchorLinks, segmentText, trimSpan } from "../src/lib/codeLinks.ts";

const link = (text: string, words: string, lines: number[], from = 0) => {
  const start = text.indexOf(words, from);
  return { start, end: start + words.length, quote: words, lines };
};

test("reanchor keeps links in place, moves them with their words, drops lost ones", () => {
  const before = "Use a hash map. Return both indexes.";
  const links = [link(before, "Use a hash map.", [2]), link(before, "Return both indexes.", [5, 6])];
  assert.deepEqual(reanchorLinks(links, before, "1\n2\n3\n4\n5\n6"), links);
  const after = "Idea: Use a dict. Return both indexes.";
  const out = reanchorLinks(links, after, "1\n2\n3\n4\n5\n6");
  assert.equal(out.length, 1);
  assert.equal(after.slice(out[0].start, out[0].end), "Return both indexes.");
});

test("reanchor drops lines past the code and links left with none", () => {
  const t = "a b c";
  const out = reanchorLinks([link(t, "a", [1, 3]), link(t, "c", [4])], t, "x\ny");
  assert.deepEqual(out, [{ start: 0, end: 1, quote: "a", lines: [1] }]);
});

test("reanchor picks the nearest free copy, like the backend", () => {
  const t = "two pointers. x. two pointers.";
  const out = reanchorLinks(
    [{ start: 17, end: 30, quote: "two pointers.", lines: [1] }, { start: 2, end: 15, quote: "two pointers.", lines: [2] }],
    t,
    "a\nb"
  );
  assert.deepEqual(out.map((l) => [l.start, l.lines]), [[0, [2]], [17, [1]]]);
});

test("trimSpan leaves out edge whitespace and refuses blank selections", () => {
  assert.deepEqual(trimSpan("  hello \n", 0, 9), { start: 2, end: 7 });
  assert.deepEqual(trimSpan("ab", 2, 0), { start: 0, end: 2 });
  assert.equal(trimSpan("a   b", 1, 4), null);
});

test("overlap check and segments cover every character in order", () => {
  const t = "0123456789";
  const links = [{ start: 6, end: 8, quote: "67", lines: [1] }, { start: 2, end: 4, quote: "23", lines: [1] }];
  assert.equal(overlappingLink(links, { start: 3, end: 5 }), 1);
  assert.equal(overlappingLink(links, { start: 4, end: 6 }), -1);
  const segs = segmentText(t, links);
  assert.deepEqual(segs.map((s) => [s.start, s.end, s.link]), [[0, 2, null], [2, 4, 1], [4, 6, null], [6, 8, 0], [8, 10, null]]);
});

test("describeLines groups runs", () => {
  assert.equal(describeLines([4]), "Line 4");
  assert.equal(describeLines([7, 2, 5, 6]), "Lines 2, 5–7");
});
