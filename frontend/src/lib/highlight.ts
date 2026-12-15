import hljs from "highlight.js/lib/core";
import bash from "highlight.js/lib/languages/bash";
import c from "highlight.js/lib/languages/c";
import cpp from "highlight.js/lib/languages/cpp";
import csharp from "highlight.js/lib/languages/csharp";
import go from "highlight.js/lib/languages/go";
import java from "highlight.js/lib/languages/java";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import kotlin from "highlight.js/lib/languages/kotlin";
import markdown from "highlight.js/lib/languages/markdown";
import plaintext from "highlight.js/lib/languages/plaintext";
import python from "highlight.js/lib/languages/python";
import ruby from "highlight.js/lib/languages/ruby";
import rust from "highlight.js/lib/languages/rust";
import sql from "highlight.js/lib/languages/sql";
import swift from "highlight.js/lib/languages/swift";
import typescript from "highlight.js/lib/languages/typescript";
import xml from "highlight.js/lib/languages/xml";
import yaml from "highlight.js/lib/languages/yaml";

/**
 * The one place code gets syntax-highlighted (highlight.js, core build with
 * the languages below registered). Used by Markdown fenced blocks, the
 * shared <CodeBlock>, and the code editor's colour layer, so all three look
 * the same.
 */

const LANGUAGES = {
  bash, c, cpp, csharp, go, java, javascript, json, kotlin, markdown,
  plaintext, python, ruby, rust, sql, swift, typescript, xml, yaml,
};
for (const [name, def] of Object.entries(LANGUAGES)) {
  if (!hljs.getLanguage(name)) hljs.registerLanguage(name, def);
}

// File extensions and names highlight.js does not know as aliases.
const EXTRA_ALIASES: Record<string, string> = {
  py3: "python", python3: "python", pyw: "python",
  jsx: "javascript", mjs: "javascript", cjs: "javascript", node: "javascript",
  tsx: "typescript", mts: "typescript",
  h: "c", hpp: "cpp", cc: "cpp", cxx: "cpp", "c++": "cpp",
  cs: "csharp", "c#": "csharp",
  kt: "kotlin", kts: "kotlin", rs: "rust", rb: "ruby",
  sh: "bash", shell: "bash", zsh: "bash", console: "bash",
  html: "xml", htm: "xml", svg: "xml",
  yml: "yaml", md: "markdown", txt: "plaintext", text: "plaintext", plain: "plaintext",
  postgres: "sql", postgresql: "sql", mysql: "sql", sqlite: "sql", psql: "sql",
};

const DISPLAY_NAMES: Record<string, string> = {
  bash: "Bash", c: "C", cpp: "C++", csharp: "C#", go: "Go", java: "Java",
  javascript: "JavaScript", json: "JSON", kotlin: "Kotlin", markdown: "Markdown",
  plaintext: "Text", python: "Python", ruby: "Ruby", rust: "Rust", sql: "SQL",
  swift: "Swift", typescript: "TypeScript", xml: "HTML", yaml: "YAML",
};

// Languages tried when a block names none (an attempt's code, a fence with no info string).
const AUTO_SUBSET = ["python", "java", "cpp", "c", "javascript", "typescript", "go", "rust", "sql", "csharp", "kotlin"];

/** The language names offered by the editor's code-block button. */
export const CODE_BLOCK_LANGUAGES = ["python", "java", "cpp", "javascript", "typescript", "sql", "go", "text"];

/**
 * Cheap checks for the languages people write here most, tried before
 * highlight.js's own guess, which is unreliable on short snippets.
 */
function sniffLanguage(code: string): string | null {
  if (/^\s*(select|with|insert|update|delete|create)\b[\s\S]*\b(from|into|set|table|as)\b/i.test(code)) return "sql";
  if (/^\s*(def|class)\s+\w+.*:\s*$/m.test(code) || /\bself\b|\belif\b|^\s*from\s+\w+\s+import\b|^\s*import\s+\w+\s*$/m.test(code)) return "python";
  if (/\b(System\.out\.|public\s+(static\s+)?(class|int|void|boolean|String|List)|private\s+\w+\s+\w+\s*[;(=]|new\s+\w+(<[^>]*>)?\s*\()/.test(code)) return "java";
  if (/#include\s*<|std::|\bcout\s*<</.test(code)) return "cpp";
  if (/\b(const|let)\s+\w+\s*=|=>|function\s+\w+\s*\(|console\.log/.test(code)) {
    return /:\s*(number|string|boolean)\b|\binterface\s+\w+/.test(code) ? "typescript" : "javascript";
  }
  return null;
}

export function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/**
 * Turns a fence info string or a file name into a registered language name.
 * "python", "py", "solution.py", "code.py title=x", "language-ts" all work.
 */
export function resolveLanguage(info?: string | null): string | null {
  if (!info) return null;
  let token = info.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
  token = token.replace(/^language-/, "").replace(/^\{\.?|\}$/g, "");
  if (!token) return null;
  const candidates = [token];
  const dot = token.lastIndexOf(".");
  if (dot >= 0 && dot < token.length - 1) candidates.push(token.slice(dot + 1));
  for (const name of candidates) {
    const mapped = EXTRA_ALIASES[name] ?? name;
    const lang = hljs.getLanguage(mapped);
    if (lang) {
      // Map an alias ("py") back to the registered name ("python").
      const registered = Object.keys(LANGUAGES).find((key) => hljs.getLanguage(key) === lang);
      return registered ?? mapped;
    }
  }
  return null;
}

export function languageLabel(language: string | null): string {
  if (!language) return "Code";
  return DISPLAY_NAMES[language] ?? language;
}

export interface HighlightResult {
  /** Highlighted HTML (spans with hljs-* classes), safe to inject. */
  html: string;
  /** The language used, or null when the code was left plain. */
  language: string | null;
}

/**
 * Highlights code. `language` may be a name, an alias or a file name. With
 * `auto` true and no known language, highlight.js guesses among common ones
 * and keeps the guess only when it is fairly sure.
 */
export function highlightCode(code: string, language?: string | null, auto = true): HighlightResult {
  const resolved = resolveLanguage(language);
  if (resolved === "plaintext") return { html: escapeHtml(code), language: "plaintext" };
  try {
    if (resolved) {
      return { html: hljs.highlight(code, { language: resolved, ignoreIllegals: true }).value, language: resolved };
    }
    if (auto && code.trim()) {
      const sniffed = sniffLanguage(code);
      if (sniffed) return { html: hljs.highlight(code, { language: sniffed, ignoreIllegals: true }).value, language: sniffed };
      const guess = hljs.highlightAuto(code, AUTO_SUBSET);
      if (guess.language && guess.relevance >= 4 && guess.relevance > (guess.secondBest?.relevance ?? 0)) {
        return { html: guess.value, language: guess.language };
      }
    }
  } catch {
    // fall through to plain text
  }
  return { html: escapeHtml(code), language: null };
}

/** How many lines `text` has, as a code view numbers them (an empty text is one line). */
export function lineCount(text: string): number {
  return text.split("\n").length;
}

/**
 * Width of a line-number column for `count` lines, as a CSS length: one `ch`
 * per digit, never under two, so the column does not jump between line 9 and 10.
 * Shared by code blocks and the code editor so their gutters line up the same way.
 */
export function lineNumberWidth(count: number): string {
  return `${Math.max(2, String(Math.max(1, count)).length)}ch`;
}

/**
 * The HTML of one code block. Markdown and <CodeBlock> both render through
 * this, so a fenced block in a note and a code submission look identical.
 */
export function codeBlockHtml(code: string, language?: string | null, options: { auto?: boolean; copy?: boolean } = {}): string {
  const { auto = true, copy = true } = options;
  const text = code.replace(/\n$/, "");
  const { lines, language: used } = highlightLines(text, language, auto);
  const cls = used ? `hljs language-${used}` : "hljs";
  // CSS numbers each line span (globals.css); the numbers are not in the text, so Copy skips them.
  const body = lines.map((line) => `<span class="code-line">${line}</span>`).join("\n");
  const copyButton = copy
    ? `<button type="button" class="code-block__copy" data-copy-code="" title="Copy code">Copy</button>`
    : "";
  return (
    `<div class="code-block">` +
    `<div class="code-block__bar"><span class="code-block__lang">${escapeHtml(languageLabel(used))}</span>${copyButton}</div>` +
    `<pre style="--ln-w:${lineNumberWidth(lines.length)}"><code class="${cls}">${body}</code></pre>` +
    `</div>`
  );
}

/**
 * Highlighted HTML for each line of `code`, for views that place lines one by
 * one (code blocks, the walkthrough). The whole code is highlighted at once,
 * so tokens that span lines keep their colour; a span still open at a line break is closed
 * there and opened again on the next line.
 */
export function highlightLines(code: string, language?: string | null, auto = true): { lines: string[]; language: string | null } {
  const { html, language: used } = highlightCode(code, language, auto);
  const lines: string[] = [];
  const open: string[] = [];
  let line = "";
  for (const part of html.split(/(<span[^>]*>|<\/span>|\n)/)) {
    if (part === "\n") {
      lines.push(line + "</span>".repeat(open.length));
      line = open.join("");
    } else if (part.startsWith("<span")) {
      open.push(part);
      line += part;
    } else if (part === "</span>") {
      open.pop();
      line += part;
    } else {
      line += part;
    }
  }
  lines.push(line);
  return { lines, language: used };
}
