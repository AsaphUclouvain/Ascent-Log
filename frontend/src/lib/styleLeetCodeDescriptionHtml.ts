/**
 * styleLeetCodeDescriptionHtml
 *
 * Takes raw HTML — from LeetCode, DataLemur, or LintCode — and returns
 * sanitized HTML with Tailwind classes injected, styled to match this app's
 * own visual language. Manual entry chooses the source from the problem URL.
 *
 * Pipeline, in order:
 *  1. Convert plain-text/markdown input to HTML and normalize source-specific
 *     description structures into the HTML shape used by the styling pass.
 *  2. Probe-parse the RAW (untrusted) html read-only to locate the actual
 *     description container, if the input is a bigger page dump. LeetCode's
 *     own markup wraps the real statement in an element matching
 *     `[data-track-load="description_content"]` /
 *     `[data-qd-rendered-description]` / `[class*="HTMLContent_html"]`.
 *     If found, only that container's innerHTML moves forward — this is
 *     what keeps a full-page paste (nav, ads, "343 comments", pagination,
 *     "Copyright © LeetCode") from ending up sanitized/styled/rendered.
 *     This probe parse is read-only and never serialized back for
 *     rendering, so doing it before sanitization is safe.
 *  3. Sanitize (DOMPurify) — always, regardless of source.
 *  4. Style pass: "Example N:" labels get their code block (and any
 *     diagram <img> that sits between the label and the <pre> — LeetCode
 *     does this on some problems) pulled into one bordered card with a
 *     small pill tag. "Constraints:" / "Note:" / similar labels get their
 *     list pulled into a neutral bordered card — no color tint (previous
 *     version used amber; removed, it looked bad).
 *  5. Spacer-only `<p>&nbsp;</p>` paragraphs (LeetCode uses these purely as
 *     blank-line separators) are deleted outright, not redecorated —
 *     spacing between sections is now handled by one thing (step 6), not
 *     both a divider AND a gap.
 *  6. Every top-level block gets moved into a single `space-y-6` wrapper,
 *     so gaps between sections (intro, rules list, note, each example,
 *     constraints) are consistent regardless of which tag each one is —
 *     rather than relying on scattered mb-3/mb-4 per tag.
 *
 * Step 0, before any of the above: if the input has no HTML tags at all —
 * i.e. it's markdown or plain text (common when a paste's clipboard only
 * carries text/plain, e.g. copying from notes, docs, or an AI response) —
 * it gets converted into real paragraph/code-block/list HTML first
 * (markdownishToHtml). Without this step, a plain-text paste with fenced
 * ```code``` blocks and blank-line-separated paragraphs would collapse
 * into ONE undifferentiated block of text with no <pre>/<p>/<ul> structure
 * for any CSS (word-wrap included) to work with — the paste looked broken
 * not because wrapping failed, but because there was nothing left to wrap.
 *
 * Fail-soft throughout: a parsing/styling error returns sanitized-but-
 * unstyled HTML rather than throwing and breaking the Review page.
 *
 * Install: npm install isomorphic-dompurify
 *
 * Usage (client component):
 *   const html = styleLeetCodeDescriptionHtml(problem.description_html);
 *   <div dangerouslySetInnerHTML={{ __html: html }} />
 *
 * Usage (Server Component / non-browser):
 *   import { parseHTML } from "linkedom";
 *   const html = styleLeetCodeDescriptionHtml(raw, {
 *     parseHtml: (h) => parseHTML(h).document as unknown as Document,
 *   });
 */

import DOMPurify from "isomorphic-dompurify";

export interface StyleLeetCodeHtmlOptions {
  /**
   * Custom HTML parser for non-browser environments (e.g. a Next.js Server
   * Component, where `window.DOMParser` doesn't exist). Must return a
   * Document exposing `.body` / `.querySelector`. Defaults to the browser's
   * native DOMParser. For SSR, pass linkedom's `parseHTML(html).document`.
   */
  parseHtml?: (html: string) => Document;
}

export type DescriptionSource = "leetcode" | "datalemur" | "lintcode";

export function getDescriptionSourceFromUrl(url: string): DescriptionSource {
  try {
    const normalizedUrl = /^[a-z][a-z\d+.-]*:/i.test(url.trim())
      ? url.trim()
      : `https://${url.trim()}`;
    const hostname = new URL(normalizedUrl).hostname.toLowerCase();
    if (hostname === "datalemur.com" || hostname.endsWith(".datalemur.com")) {
      return "datalemur";
    }
    if (hostname === "lintcode.com" || hostname.endsWith(".lintcode.com")) {
      return "lintcode";
    }
  } catch {
    return "leetcode";
  }
  return "leetcode";
}

const SANITIZE_CONFIG = {
  ALLOWED_TAGS: [
    "p", "div", "span", "strong", "em", "b", "i", "u",
    "ul", "ol", "li", "pre", "code", "sup", "sub", "br", "hr",
    "table", "thead", "tbody", "tr", "td", "th",
    "img", "a", "h1", "h2", "h3", "h4", "font",
  ],
  ALLOWED_ATTR: ["class", "href", "target", "rel", "src", "alt", "face", "style"],
};

// Applied to every matching element that hasn't already been claimed by a
// more specific pass (see the [data-ll-styled] guard in run()). No mb-*
// here anymore — section-to-section spacing comes from the single
// space-y-6 wrapper added at the end (wrapSectionsWithGap), not from
// per-tag bottom margins. Keeping both would double the gap.
const BASE_TAG_CLASSES: Record<string, string> = {
  h1: "text-2xl font-serif font-bold text-stone-900",
  h2: "text-xl font-serif font-bold text-stone-900",
  h3: "text-lg font-semibold text-stone-900",
  h4: "text-base font-semibold text-stone-900",
  p: "text-stone-700 leading-relaxed",
  ul: "list-disc pl-5 space-y-1 text-stone-700",
  ol: "list-decimal pl-5 space-y-1 text-stone-700",
  li: "leading-relaxed",
  code: "font-mono text-[0.85em] bg-teal-50 text-teal-800 px-1.5 py-0.5 rounded",
  sup: "text-[0.7em]",
  sub: "text-[0.7em]",
  a: "text-teal-700 underline underline-offset-2 hover:text-teal-800",
  table: "w-full border-collapse text-sm",
  th: "border border-stone-300 bg-stone-100 px-2 py-1 text-left font-medium",
  td: "border border-stone-300 px-2 py-1",
  img: "rounded-md border border-stone-200 max-w-full",
  hr: "border-stone-200",
};

const EXAMPLE_LABEL_CLASSES =
  "inline-flex items-center gap-1.5 font-mono text-[11px] tracking-wide " +
  "uppercase text-teal-700 bg-teal-50 border border-teal-200 rounded-full px-2.5 py-0.5";

// No color — matches feedback that the amber Constraints card looked bad.
// Same neutral stone card the rest of the description uses.
const NEUTRAL_LABEL_CLASSES = "block font-mono text-[11px] tracking-wide uppercase text-stone-500 mb-1";

function escapeHtml(str: string): string {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Backtick spans -> <code>, remaining single line breaks -> <br>. Assumes
 * the caller already isolated one paragraph's worth of markdown text. */
function inlineMarkdownToHtml(block: string): string {
  const escaped = escapeHtml(block);
  const withCode = escaped.replace(/`([^`\n]+)`/g, (_m, code) => `<code>${code}</code>`);
  return withCode.replace(/\n/g, "<br>");
}

/** True "Example N:" / "Constraints:" / "Note:" — the whole line is just
 * the label, nothing else. Matches the same shape LeetCode's own HTML uses
 * (a <p><strong>Example 1:</strong></p> on its own), so wrapping it the
 * same way here lets styleLabeledBlocks pick it up identically later. */
function markdownLabelToHtml(line: string): string | null {
  const trimmed = line.trim();
  if (/^example\s*\d*:?$/i.test(trimmed)) {
    return `<p><strong class="example">${escapeHtml(trimmed)}</strong></p>`;
  }
  if (/^(constraints|note):?$/i.test(trimmed)) {
    return `<p><strong>${escapeHtml(trimmed)}</strong></p>`;
  }
  return null;
}

/** A block where every non-empty line starts with a markdown bullet. */
function isBulletBlock(block: string): boolean {
  const lines = block.split("\n").filter((l) => l.trim());
  return lines.length > 0 && lines.every((l) => /^[*-]\s+/.test(l.trim()));
}

function bulletBlockToHtml(block: string): string {
  const items = block
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => l.replace(/^[*-]\s+/, ""))
    .map((item) => `<li>${inlineMarkdownToHtml(item)}</li>`)
    .join("");
  return `<ul>${items}</ul>`;
}

/**
 * Converts plain-text/markdown (fenced ```code``` blocks, blank-line
 * paragraphs, `*`/`-` bullet lists, `` `inline code` ``, and standalone
 * "Example N:" / "Constraints:" / "Note:" lines) into real HTML matching
 * the shape the rest of this pipeline already knows how to style. This is
 * a small, deliberately scoped converter for the common LeetCode-statement
 * shape — not a general markdown parser.
 */
function markdownishToHtml(text: string): string {
  const fences: string[] = [];
  const withPlaceholders = text.replace(/```[a-zA-Z0-9]*\n?([\s\S]*?)```/g, (_m, code) => {
    fences.push(code.replace(/\n+$/, ""));
    return `\u0000FENCE${fences.length - 1}\u0000`;
  });

  const blocks = withPlaceholders.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);

  const html = blocks.map((block) => {
    const fenceMatch = block.match(/^\u0000FENCE(\d+)\u0000$/);
    if (fenceMatch) {
      return `<pre>${escapeHtml(fences[Number(fenceMatch[1])])}</pre>`;
    }
    const label = markdownLabelToHtml(block);
    if (label) return label;
    if (isBulletBlock(block)) return bulletBlockToHtml(block);
    return `<p>${inlineMarkdownToHtml(block)}</p>`;
  });

  return html.join("\n");
}

/** Heuristic: does this look like it already has real HTML tags, or is it
 * plain text/markdown that needs converting first? Require a valid tag-name
 * boundary so comparisons such as `nums[i] < nums[j]` are not mistaken for
 * markup just because a later `>` appears in the statement. */
function looksLikeHtml(str: string): boolean {
  return /<\/?[a-z][a-z0-9:-]*(?:\s[^<>]*|\/)?\s*>/i.test(str);
}

function isDefaultParserAvailable(): boolean {
  return typeof window !== "undefined" && typeof window.DOMParser !== "undefined";
}

function defaultParseHtml(html: string): Document {
  if (!isDefaultParserAvailable()) {
    throw new Error(
      "styleLeetCodeDescriptionHtml: no browser DOMParser available. " +
      "Pass `options.parseHtml` (e.g. linkedom's parseHTML) when calling " +
      "this outside the browser."
    );
  }
  return new DOMParser().parseFromString(html, "text/html");
}

/**
 * Read-only probe on the RAW (unsanitized) html to find LeetCode's actual
 * description container, if this is a bigger page paste. Never serialized
 * back for rendering — only used to narrow what we sanitize next.
 */
function extractContentHtml(rawHtml: string, parseHtml: (h: string) => Document): string {
  let probe: Document;
  try {
    probe = parseHtml(rawHtml);
  } catch {
    return rawHtml;
  }
  const container = probe.querySelector(
    '[data-track-load="description_content"], [data-qd-rendered-description], [class*="HTMLContent_html"]'
  );
  return container ? container.innerHTML : rawHtml;
}

function extractLintCodeContent(rawHtml: string, parseHtml: (html: string) => Document): string {
  const probe = parseHtml(rawHtml);
  const root = probe.querySelector('[class*="problem-description-content"]');
  if (!root) return rawHtml;

  return Array.from(root.querySelectorAll(".react-markdown"))
    .filter((content) => !content.closest('[class*="connection"]'))
    .map((content) => content.innerHTML)
    .join("\n");
}

function tableAsText(table: Element): string {
  return Array.from(table.querySelectorAll("tr"))
    .map((row) =>
      Array.from(row.querySelectorAll("th, td"))
        .map((cell) => (cell.textContent ?? "").trim())
        .join("\t")
    )
    .join("\n");
}

function normalizeLintCodeExamples(doc: Document): void {
  const exampleLabel = (element: Element) =>
    element.tagName.toLowerCase() === "p" &&
    /^example\s+\d+$/i.test((element.textContent ?? "").trim());
  const sectionBoundary = (element: Element) =>
    element.tagName.toLowerCase().match(/^h[1-6]$/) !== null ||
    /^(constraints?|notes?):?$/i.test((element.textContent ?? "").trim());

  Array.from(doc.querySelectorAll("p")).forEach((label) => {
    if (!exampleLabel(label)) return;

    const labelText = (label.textContent ?? "").trim();
    const strong = label.querySelector("strong");
    if (strong) strong.textContent = `${labelText}:`;
    else label.textContent = `${labelText}:`;
    label.querySelector("strong")?.setAttribute("class", "example");

    const lines: string[] = [];
    let node = label.nextElementSibling;
    while (node && !exampleLabel(node) && !sectionBoundary(node)) {
      if (node.tagName.toLowerCase() === "table") {
        lines.push(tableAsText(node));
      } else {
        const tables = Array.from(node.querySelectorAll("table"));
        const content = node.cloneNode(true) as Element;
        content.querySelectorAll("table").forEach((table) => table.remove());
        const text = (content.textContent ?? "").trim();
        if (text) lines.push(text);
        lines.push(...tables.map(tableAsText));
      }
      const next = node.nextElementSibling;
      node.remove();
      node = next;
    }

    if (lines.length > 0) {
      const pre = doc.createElement("pre");
      pre.textContent = lines.join("\n");
      label.after(pre);
    }
  });
}

function addClasses(el: Element, classes: string): void {
  if (!classes) return;
  const existing = (el.getAttribute("class") || "").split(" ").filter(Boolean);
  const incoming = classes.split(" ").filter(Boolean);
  el.setAttribute("class", Array.from(new Set([...existing, ...incoming])).join(" "));
}

function markStyled(el: Element): void {
  el.setAttribute("data-ll-styled", "true");
}

function isExampleLabel(text: string): boolean {
  return /^example\s*\d*:?$/i.test(text);
}

/** "Constraints:", "Note:", and similar single/short-phrase labels. */
function isNeutralLabel(text: string): boolean {
  return /^[a-z][a-z\s]*:$/i.test(text) && !isExampleLabel(text);
}

/** Wraps `el` in a new <div classes>, in place. Returns the wrapper. */
function wrapInDiv(doc: Document, el: Element, classes: string): Element {
  const wrapper = doc.createElement("div");
  addClasses(wrapper, classes);
  el.parentNode?.insertBefore(wrapper, el);
  wrapper.appendChild(el);
  return wrapper;
}

/** Walks forward from `start`, collecting siblings whose tag is in `allowedTags`. */
function collectContinuation(start: Element, allowedTags: string[]): Element[] {
  const collected: Element[] = [];
  let node = start.nextElementSibling;
  while (node && allowedTags.includes(node.tagName.toLowerCase())) {
    collected.push(node);
    node = node.nextElementSibling;
  }
  return collected;
}

/**
 * Finds "Example N:" / "Constraints:" / "Note:" header elements and merges
 * each with its following continuation block(s) into one card. Marks every
 * element it touches with data-ll-styled so the generic pass (step below)
 * doesn't apply conflicting utility classes on top of these.
 */
function styleLabeledBlocks(doc: Document, root: Element): void {
  Array.from(root.querySelectorAll("strong")).forEach((strong) => {
    if (strong.hasAttribute("data-ll-styled")) return;
    const text = (strong.textContent ?? "").trim();
    const container = strong.closest("p") ?? strong;
    if (container.hasAttribute("data-ll-styled")) return;

    if (isExampleLabel(text)) {
      // img, then pre — some problems (e.g. Valid Sudoku) put a diagram
      // between the label and the code block, not directly after it.
      const continuation = collectContinuation(container, ["img", "pre"]);
      if (continuation.length === 0) return;
      addClasses(strong, EXAMPLE_LABEL_CLASSES);
      markStyled(strong);
      const card = wrapInDiv(doc, container, "border border-stone-200 rounded-lg p-4 space-y-3 bg-white");
      continuation.forEach((el) => {
        if (el.localName === 'pre')
          el.className="whitespace-pre-wrap break-words";
        card.appendChild(el);
        markStyled(el);
      });
      markStyled(card);
      return;
    }

    if (isNeutralLabel(text)) {
      const continuation = collectContinuation(container, ["ul", "ol"]);
      if (continuation.length === 0) return;
      addClasses(strong, NEUTRAL_LABEL_CLASSES);
      markStyled(strong);
      const card = wrapInDiv(doc, container, "border border-stone-200 rounded-lg p-4 space-y-2 bg-white");
      continuation.forEach((el) => {
        addClasses(el, "list-none pl-0 space-y-1 font-mono text-[13px] text-stone-700");
        markStyled(el);
        card.appendChild(el);
      });
      markStyled(card);
    }
  });
}

/** Deletes LeetCode's `&nbsp;`-only spacer <p> tags outright — the
 * space-y-6 wrapper (final step) now owns section spacing, so a leftover
 * empty paragraph would just add a redundant extra gap. */
function removeSpacerParagraphs(root: Element): void {
  Array.from(root.querySelectorAll("p")).forEach((p) => {
    if (p.hasAttribute("data-ll-styled")) return;
    const text = (p.textContent ?? "").replace(/\u00a0/g, "").trim();
    if (text === "") p.remove();
  });
}

/** Code-block styling for any <pre> not already inside a labeled card. */
function stylePreBlocks(root: Element): void {
  root.querySelectorAll("pre:not([data-ll-styled])").forEach((pre) => {
    addClasses(
      pre,
      "font-mono text-[13px] leading-relaxed bg-stone-50 border border-stone-200 " +
      "rounded-md px-4 py-3 overflow-x-auto whitespace-pre-wrap"
    );
  });
}

/** Generic base styling for everything not already claimed by a specific pass. */
function styleRemainingTags(root: Element): void {
  Object.entries(BASE_TAG_CLASSES).forEach(([tag, classes]) => {
    root.querySelectorAll(`${tag}:not([data-ll-styled])`).forEach((el) => addClasses(el, classes));
  });
}

/** Moves every top-level child of `root` into one space-y-6 wrapper, so
 * gaps between sections are consistent regardless of tag type. */
function wrapSectionsWithGap(doc: Document, root: Element): Element {
  const wrapper = doc.createElement("div");
  addClasses(wrapper, "space-y-6");
  while (root.firstChild) {
    wrapper.appendChild(root.firstChild);
  }
  return wrapper;
}

function normalizeExampleBlocks(doc: Document): void {
  Array.from(doc.querySelectorAll("p")).forEach((label) => {
    const strong = label.querySelector("strong");
    if (!strong || !isExampleLabel((strong.textContent ?? "").trim())) return;

    let block = label.nextElementSibling;
    while (block?.tagName.toLowerCase() === "p" && !(block.textContent ?? "").replace(/\u00a0/g, "").trim()) {
      const spacer = block;
      block = block.nextElementSibling;
      spacer.remove();
    }
    if (!block || !block.classList.contains("example-block")) return;

    const pre = doc.createElement("pre");
    const paragraphs = Array.from(block.children).filter(
      (child) => child.tagName.toLowerCase() === "p"
    );
    if (paragraphs.length > 0) {
      paragraphs.forEach((paragraph, index) => {
        while (paragraph.firstChild) pre.appendChild(paragraph.firstChild);
        if (index < paragraphs.length - 1) pre.appendChild(doc.createElement("br"));
      });
    } else {
      while (block.firstChild) pre.appendChild(block.firstChild);
    }
    block.replaceWith(pre);
  });
}

export function normalizeProblemDescriptionHtml(
  rawHtml: string | null | undefined,
  source: DescriptionSource = "leetcode",
  options: StyleLeetCodeHtmlOptions = {}
): string {
  if (!rawHtml || !rawHtml.trim()) return "";

  const parseHtml = options.parseHtml ?? defaultParseHtml;
  const withStructure = looksLikeHtml(rawHtml) ? rawHtml : markdownishToHtml(rawHtml);

  let narrowed: string;
  try {
    narrowed = source === "lintcode"
      ? extractLintCodeContent(withStructure, parseHtml)
      : extractContentHtml(withStructure, parseHtml);
  } catch {
    narrowed = withStructure;
  }

  const clean = DOMPurify.sanitize(narrowed, SANITIZE_CONFIG);

  let doc: Document;
  try {
    doc = parseHtml(clean);
  } catch (err) {
    console.warn("normalizeProblemDescriptionHtml: returning sanitized HTML —", err);
    return clean;
  }

  try {
    normalizeExampleBlocks(doc);
    if (source === "lintcode") normalizeLintCodeExamples(doc);
    if (source !== "leetcode") {
      doc.body.querySelectorAll("[style], [class]").forEach((element) => {
        element.removeAttribute("style");
        element.removeAttribute("class");
      });
    }
    return doc.body.innerHTML;
  } catch (err) {
    console.warn("normalizeProblemDescriptionHtml: normalization failed —", err);
    return clean;
  }
}

export function normalizeLeetCodeDescriptionHtml(
  rawHtml: string | null | undefined,
  options: StyleLeetCodeHtmlOptions = {}
): string {
  return normalizeProblemDescriptionHtml(rawHtml, "leetcode", options);
}

export function styleLeetCodeDescriptionHtml(
  rawHtml: string | null | undefined,
  options: StyleLeetCodeHtmlOptions = {}
): string {
  if (!rawHtml || !rawHtml.trim()) return "";

  const parseHtml = options.parseHtml ?? defaultParseHtml;
  const normalized = normalizeProblemDescriptionHtml(rawHtml, "leetcode", options);
  const clean = DOMPurify.sanitize(normalized, SANITIZE_CONFIG);

  let doc: Document;
  try {
    doc = parseHtml(clean);
  } catch (err) {
    console.warn("styleLeetCodeDescriptionHtml: falling back to unstyled HTML —", err);
    return clean;
  }

  try {
    const root = doc.body;
    styleLabeledBlocks(doc, root);   // must run first — claims elements via data-ll-styled
    removeSpacerParagraphs(root);
    stylePreBlocks(root);
    styleRemainingTags(root);        // runs last — only touches unclaimed elements
    const wrapper = wrapSectionsWithGap(doc, root);
    return wrapper.outerHTML;
  } catch (err) {
    console.warn("styleLeetCodeDescriptionHtml: styling pass failed, returning sanitized HTML —", err);
    return clean;
  }
}