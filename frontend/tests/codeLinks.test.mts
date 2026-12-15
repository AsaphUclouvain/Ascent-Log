import { test } from "node:test";
import assert from "node:assert/strict";
import { describeLines, overlappingLink, reanchorLinks, segmentText, trimSpan } from "../src/lib/codeLinks.ts";

const link = (text: string, words: string, lines: number[], from = 0) => {
  const start = text.indexOf(words, from);
  return { start, end: start + words.length, quote: words, lines, ranges: [] as ReturnType<typeof codeRange>[] };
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
  assert.deepEqual(out, [{ start: 0, end: 1, quote: "a", lines: [1], ranges: [] }]);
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

import { codeRange, codeRows, decorateLine, describeTarget, focusOf, rangeLines, lineStarts, reanchorRange, togglePiece } from "../src/lib/codeLinks.ts";

const CODE = "for i in range(n):\n    total += a[i]\n    best = max(best, a[i])";
const at = (piece: string, nth = 0, code = CODE) => {
  let s = -1;
  for (let k = 0; k <= nth; k++) s = code.indexOf(piece, s + 1);
  return codeRange(code, s, s + piece.length);
};

test("a code piece follows its surroundings, never another copy of its text", () => {
  const r = at("a[i]", 1);
  const edited = "# sum and max\n" + CODE;
  const moved = reanchorRange(r, edited)!;
  assert.equal(edited.slice(moved.start - 6, moved.end), "best, a[i]");
  assert.equal(reanchorRange(r, "x = a[i]\ny = a[i]\n"), null); // ambiguous: dropped
  assert.equal(reanchorRange(r, "print(a[i])")!.start, 6); // the only copy
  assert.deepEqual(reanchorRange(r, CODE), r); // unchanged code: unchanged piece
});

test("reanchor keeps pieces, drops lost ones, keeps a link with pieces but no lines", () => {
  const notes = "Sum it. Track the best.";
  const links = [
    { ...link(notes, "Sum it.", []), ranges: [at("total += a[i]")] },
    { ...link(notes, "Track the best.", [3]), ranges: [at("max")] },
  ];
  assert.deepEqual(reanchorLinks(links, notes, CODE), links);
  const out = reanchorLinks(links, notes, CODE.replace("total += a[i]", "total = total + a[i]"));
  assert.equal(out.length, 1); // the first link lost its only piece
  assert.equal(out[0].ranges![0].quote, "max");
});

test("togglePiece merges touching pieces and removes a piece selected again", () => {
  const one = togglePiece([], CODE, { start: 4, end: 5 });
  const merged = togglePiece(one, CODE, { start: 5, end: 8 });
  assert.equal(merged.length, 1);
  assert.equal(merged[0].quote, "i in");
  const two = togglePiece(merged, CODE, { start: 30, end: 34 });
  assert.equal(two.length, 2);
  assert.deepEqual(togglePiece(two, CODE, { start: 30, end: 34 }), merged);
});

test("rangeLines and describeTarget", () => {
  const starts = lineStarts(CODE);
  assert.deepEqual(rangeLines(starts, at("a[i]\n    best")), [2, 3]);
  assert.deepEqual(rangeLines(starts, at("i", 0)), [1]);
  assert.equal(describeTarget({ lines: [2, 3], ranges: [at("a[i]")] }), "Lines 2–3 · “a[i]”");
  assert.equal(describeTarget({ lines: [] }), "No code yet");
});

test("decorateLine marks inside tokens, keeps entities as one character, hides runs", () => {
  const html = '<span class="hljs-keyword">if</span> a &lt; b:';
  // "if a < b:" — mark "a < b" (offsets 3..8)
  const marked = decorateLine(html, [{ start: 3, end: 8, className: "x", links: [2] }]);
  assert.equal(marked, '<span class="hljs-keyword">if</span> <mark class="walkthrough__piece x" data-links="2">a &lt; b</mark>:');
  const hidden = decorateLine(html, [{ start: 0, end: 2, hidden: true }, { start: 5, end: 6, hidden: true }]);
  assert.equal((hidden.match(/walkthrough__hidden/g) ?? []).length, 2);
  assert.ok(!hidden.includes(">if<") && !hidden.includes("&lt;"));
  assert.ok(hidden.includes('data-len="2"') && hidden.includes('data-len="1"'));
  assert.equal(decorateLine(html, []), html);
});

test("codeRows: all, hide and only keep line numbers and never touch the code", () => {
  const focus = focusOf([{ start: 0, end: 1, quote: "x", lines: [1], ranges: [at("a[i]", 1)] }]);
  assert.deepEqual(codeRows(CODE, "all", focus).map((r) => r.kind === "line" && r.line), [1, 2, 3]);
  const hide = codeRows(CODE, "hide", focus);
  assert.deepEqual(hide[0], { kind: "line", line: 1, hidden: [{ start: 0, end: 18 }] });
  assert.deepEqual(hide[1], { kind: "line", line: 2, hidden: [] });
  const l3 = "    best = max(best, a[i])";
  assert.deepEqual(hide[2], { kind: "line", line: 3, hidden: [{ start: l3.indexOf("a[i]"), end: l3.length - 1 }] });
  const only = codeRows(CODE, "only", focus);
  assert.deepEqual(only[0], { kind: "line", line: 1, hidden: [] });
  assert.deepEqual(only[1], { kind: "fold", from: 2, to: 2 });
  assert.deepEqual(only[2], { kind: "line", line: 3, hidden: [{ start: 0, end: l3.indexOf("a[i]") }, { start: l3.length - 1, end: l3.length }] });
  // Overlapping pieces of two links hide once.
  const two = focusOf([
    { start: 0, end: 1, quote: "x", lines: [], ranges: [at("best = max")] },
    { start: 2, end: 3, quote: "y", lines: [], ranges: [at("max(best")] },
  ]);
  assert.deepEqual(codeRows(CODE, "hide", two)[2], { kind: "line", line: 3, hidden: [{ start: 4, end: 19 }] });
});
