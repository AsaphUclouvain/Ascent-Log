/**
 * Text edits behind the Markdown editor's toolbar and shortcuts. Each one
 * takes the text and the selection and returns the new text and selection,
 * so they stay pure and testable.
 */

export interface Edit {
  value: string;
  start: number;
  end: number;
}

export type InlineMark = "bold" | "italic" | "strike" | "code";
export type LineMark = "heading" | "quote" | "ul" | "ol" | "task";
export type BlockKind = "table" | "hr";

const INLINE: Record<InlineMark, { token: string; placeholder: string }> = {
  bold: { token: "**", placeholder: "bold text" },
  italic: { token: "_", placeholder: "italic text" },
  strike: { token: "~~", placeholder: "struck text" },
  code: { token: "`", placeholder: "code" },
};

/** Wraps the selection in a mark, or removes the mark when it is already there. */
export function toggleInline(text: string, start: number, end: number, mark: InlineMark): Edit {
  const { token, placeholder } = INLINE[mark];
  const before = text.slice(0, start);
  const selected = text.slice(start, end);
  const after = text.slice(end);

  if (before.endsWith(token) && after.startsWith(token)) {
    return {
      value: before.slice(0, -token.length) + selected + after.slice(token.length),
      start: start - token.length,
      end: end - token.length,
    };
  }
  if (selected.length > 4 && selected.startsWith(token) && selected.endsWith(token)) {
    const inner = selected.slice(token.length, -token.length);
    return { value: before + inner + after, start, end: start + inner.length };
  }
  const inner = selected || placeholder;
  return {
    value: before + token + inner + token + after,
    start: start + token.length,
    end: start + token.length + inner.length,
  };
}

function lineBounds(text: string, start: number, end: number) {
  const lineStart = text.lastIndexOf("\n", start - 1) + 1;
  const nl = text.indexOf("\n", end > start && text[end - 1] === "\n" ? end - 1 : end);
  const lineEnd = nl < 0 ? text.length : nl;
  return { lineStart, lineEnd };
}

const LINE_PATTERNS: Record<LineMark, RegExp> = {
  heading: /^#{1,6} /,
  quote: /^> ?/,
  ul: /^[-*+] (?!\[[ xX]\] )/,
  ol: /^\d+[.)] /,
  task: /^[-*+] \[[ xX]\] /,
};
// Any list or quote marker, removed before a different one is applied.
const ANY_MARKER = /^(?:#{1,6} |> ?|[-*+] \[[ xX]\] |[-*+] |\d+[.)] )/;

/**
 * Adds a line marker (heading, quote, bullet, number, task box) to every
 * selected line, or removes it when every line already has it.
 */
export function toggleLinePrefix(text: string, start: number, end: number, mark: LineMark): Edit {
  const { lineStart, lineEnd } = lineBounds(text, start, end);
  const lines = text.slice(lineStart, lineEnd).split("\n");
  const pattern = LINE_PATTERNS[mark];
  const content = lines.filter((l) => l.trim());
  const allHave = content.length > 0 && content.every((l) => pattern.test(l.trimStart()));

  let n = 0;
  const next = lines.map((line) => {
    if (!line.trim() && lines.length > 1) return line;
    const indent = line.match(/^\s*/)?.[0] ?? "";
    const body = line.slice(indent.length);
    if (allHave) return indent + body.replace(pattern, "");
    const bare = body.replace(ANY_MARKER, "");
    n += 1;
    const prefix =
      mark === "heading" ? "## " :
      mark === "quote" ? "> " :
      mark === "ul" ? "- " :
      mark === "ol" ? `${n}. ` :
      "- [ ] ";
    return indent + prefix + bare;
  });

  const replaced = next.join("\n");
  const value = text.slice(0, lineStart) + replaced + text.slice(lineEnd);
  if (start === end && lines.length === 1) {
    const cursor = Math.max(lineStart, start + (replaced.length - (lineEnd - lineStart)));
    return { value, start: cursor, end: cursor };
  }
  return { value, start: lineStart, end: lineStart + replaced.length };
}

/** Puts a block on its own lines, with a blank line before and after it. */
function placeBlock(text: string, start: number, end: number, block: string) {
  const before = text.slice(0, start);
  const after = text.slice(end);
  const lead = !before ? "" : before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
  const trail = !after ? "\n" : after.startsWith("\n\n") ? "" : after.startsWith("\n") ? "\n" : "\n\n";
  return { value: before + lead + block + trail + after, blockStart: start + lead.length };
}

/**
 * Fences the selection as a code block in `language`. With nothing selected
 * the cursor lands inside the empty block.
 */
export function insertCodeBlock(text: string, start: number, end: number, language: string): Edit {
  const selected = text.slice(start, end).replace(/\n$/, "");
  const lang = language === "text" ? "" : language;
  const block = "```" + lang + "\n" + selected + "\n```";
  const { value, blockStart } = placeBlock(text, start, end, block);
  const codeStart = blockStart + 3 + lang.length + 1;
  return { value, start: codeStart, end: codeStart + selected.length };
}

export function insertBlock(text: string, start: number, end: number, kind: BlockKind): Edit {
  if (kind === "hr") {
    const { value, blockStart } = placeBlock(text, start, end, "---");
    const cursor = Math.min(value.length, blockStart + 4);
    return { value, start: cursor, end: cursor };
  }
  const block = "| Column | Column |\n| ------ | ------ |\n| Cell   | Cell   |";
  const { value, blockStart } = placeBlock(text, start, end, block);
  return { value, start: blockStart + 2, end: blockStart + 8 };
}

/** `[selection](url)`, with "url" selected so it can be typed over. */
export function insertLink(text: string, start: number, end: number): Edit {
  const selected = text.slice(start, end);
  const isUrl = /^https?:\/\/\S+$/.test(selected);
  const label = isUrl ? "link text" : selected || "link text";
  const url = isUrl ? selected : "https://";
  const snippet = `[${label}](${url})`;
  const value = text.slice(0, start) + snippet + text.slice(end);
  if (isUrl || selected) {
    const s = isUrl ? start + 1 : start + label.length + 3;
    return { value, start: s, end: s + (isUrl ? label.length : url.length) };
  }
  return { value, start: start + 1, end: start + 1 + label.length };
}

const CONTINUE = /^(\s*)(> |[-*+] \[[ xX]\] |[-*+] |(\d+)([.)]) )/;

/**
 * Enter inside a list or quote: the next line gets the same marker (the
 * next number for a numbered list, an empty box for a task). Enter on a
 * marker with nothing after it ends the list. Null when the line is not a
 * list line, so Enter behaves normally.
 */
export function continueList(text: string, start: number, end: number): Edit | null {
  if (start !== end) return null;
  const lineStart = text.lastIndexOf("\n", start - 1) + 1;
  const line = text.slice(lineStart, start);
  const m = CONTINUE.exec(line);
  if (!m) return null;
  const [whole, indent, marker, num, sep] = m;

  if (line.length === whole.length && !text.slice(start).split("\n")[0].trim()) {
    const value = text.slice(0, lineStart) + text.slice(start);
    return { value, start: lineStart, end: lineStart };
  }
  const nextMarker =
    num ? `${Number(num) + 1}${sep} ` :
    /\[[ xX]\]/.test(marker) ? marker.replace(/\[[xX]\]/, "[ ]") :
    marker;
  const insertion = "\n" + indent + nextMarker;
  const value = text.slice(0, start) + insertion + text.slice(end);
  const cursor = start + insertion.length;
  return { value, start: cursor, end: cursor };
}
