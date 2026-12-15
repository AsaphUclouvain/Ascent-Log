import { test } from "node:test";
import assert from "node:assert/strict";
import { codeBlockHtml, lineCount, lineNumberWidth } from "../src/lib/highlight.ts";

// The text a browser reads out of the block's <code> (what Copy copies): tags gone, entities decoded.
const codeText = (html: string) =>
  (html.match(/<code[^>]*>([\s\S]*)<\/code>/)?.[1] ?? "")
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, "&");

test("a code block wraps every line in its own numbered span", () => {
  const html = codeBlockHtml("def f(x):\n    return x\n\nprint(f(1))", "python");
  assert.equal((html.match(/<span class="code-line">/g) ?? []).length, 4);
});

test("the numbers are not in the code's text, so Copy gets the code unchanged", () => {
  const code = 'def f(s):\n    """multi\n    line"""\n\treturn s < 3 and s > "a"\n';
  const html = codeBlockHtml(code, "python");
  assert.equal(codeText(html), code.replace(/\n$/, ""));
  assert.doesNotMatch(codeText(html), /^1/);
});

test("a token spanning lines keeps its colour on each line", () => {
  const html = codeBlockHtml('x = """a\nb"""', "python");
  const lines = html.match(/<span class="code-line">[\s\S]*?(?=<span class="code-line">|<\/code>)/g) ?? [];
  assert.equal(lines.length, 2);
  assert.match(lines[1], /hljs-string/);
});

test("the gutter is as wide as the largest line number, at least two digits", () => {
  assert.equal(lineCount(""), 1);
  assert.equal(lineCount("a\nb\n"), 3);
  assert.equal(lineNumberWidth(1), "2ch");
  assert.equal(lineNumberWidth(99), "2ch");
  assert.equal(lineNumberWidth(100), "3ch");
  assert.match(codeBlockHtml("a\nb", "text"), /--ln-w:2ch/);
});
