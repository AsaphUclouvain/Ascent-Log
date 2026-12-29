import DOMPurify from "isomorphic-dompurify";
import { Marked, type Tokens } from "marked";
import { ENDPOINTS, apiUrl } from "../config/api";
import { codeBlockHtml, escapeHtml } from "./highlight";

/**
 * Markdown -> safe HTML.
 *
 * Parsing is done by `marked` (CommonMark + GFM: tables, task lists,
 * strikethrough, nested lists, fenced code). The HTML is then sanitized with
 * DOMPurify, so raw HTML or `javascript:` links in notes can never run.
 *
 * App-specific bits:
 *   - `![alt](image:12)` and `![alt](/images/12)` point at uploaded images.
 *   - `![alt](src =300x200)`, `=300` or `=x200` set an image's size.
 *   - A resolver lets the editor show not-yet-uploaded local images.
 *   - Fenced code is highlighted by highlight.js (see ./highlight). The info
 *     string may be a language or a file name: ```python, ```py, ```solution.py.
 *   - Inline `code` gets the shared `inline-code` class.
 */

export type ImageSrcResolver = (src: string) => string | null | undefined;

function resolveImageSrc(src: string, resolver?: ImageSrcResolver): string {
  const value = src.trim();
  const resolved = resolver?.(value);
  if (resolved) return resolved;
  const uploaded = /^image:(\d+)$/.exec(value);
  if (uploaded) return apiUrl(ENDPOINTS.images.one(uploaded[1]));
  if (/^\/images\/\d+$/.test(value)) return apiUrl(value);
  return value;
}

function escapeAttr(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function imageHtml(alt: string, src: string, resolver?: ImageSrcResolver, width?: number, height?: number): string {
  const size = [width ? `width="${width}"` : "", height ? `height="${height}"` : ""].filter(Boolean).join(" ");
  const style = width ? ` style="max-width:100%;height:auto${height ? `;aspect-ratio:${width}/${height}` : ""}"` : "";
  return `<img alt="${escapeAttr(alt)}" src="${escapeAttr(resolveImageSrc(src, resolver))}"${size ? ` ${size}` : ""}${style} loading="lazy" />`;
}

// `![alt](src =WxH)` is not CommonMark, so it gets its own small inline rule.
const SIZED_IMAGE_RE = /^!\[([^\]]*)\]\(\s*(\S+?)\s+=(?:(\d+)(?:x(\d+))?|x(\d+))\s*\)/;

function buildParser(resolver?: ImageSrcResolver): Marked {
  const parser = new Marked({ gfm: true, breaks: true });
  parser.use({
    extensions: [
      {
        name: "sizedImage",
        level: "inline",
        start(src: string) {
          const i = src.indexOf("![");
          return i < 0 ? undefined : i;
        },
        tokenizer(src: string) {
          const m = SIZED_IMAGE_RE.exec(src);
          if (!m) return undefined;
          const width = m[3] ? Number(m[3]) : undefined;
          const height = m[4] ? Number(m[4]) : m[5] ? Number(m[5]) : undefined;
          return { type: "sizedImage", raw: m[0], alt: m[1], src: m[2], width, height };
        },
        renderer(token) {
          const t = token as unknown as { alt: string; src: string; width?: number; height?: number };
          return imageHtml(t.alt, t.src, resolver, t.width || undefined, t.height || undefined);
        },
      },
    ],
    renderer: {
      code({ text, lang }: Tokens.Code) {
        return codeBlockHtml(text, lang);
      },
      codespan({ text }: Tokens.Codespan) {
        return `<code class="inline-code">${escapeHtml(text)}</code>`;
      },
      image({ href, text }: Tokens.Image) {
        return imageHtml(text, href, resolver);
      },
      link({ href, title, tokens }: Tokens.Link) {
        const label = this.parser.parseInline(tokens);
        const t = title ? ` title="${escapeAttr(title)}"` : "";
        return `<a href="${escapeAttr(href)}"${t} target="_blank" rel="noopener noreferrer">${label}</a>`;
      },
    },
  });
  return parser;
}

const defaultParser = buildParser();

// Allow blob: for local image previews in the editor, plus the usual safe schemes.
const ALLOWED_URI = /^(?:(?:https?|mailto|tel|blob):|[^a-z]|[a-z+.-]+(?:[^a-z+.\-:]|$))/i;

let hookInstalled = false;
function ensureRelHook(): void {
  if (hookInstalled || typeof DOMPurify.addHook !== "function") return;
  DOMPurify.addHook("afterSanitizeAttributes", (node) => {
    if (node.tagName === "A" && node.getAttribute("target") === "_blank") {
      node.setAttribute("rel", "noopener noreferrer");
    }
  });
  hookInstalled = true;
}

export function sanitizeHtml(html: string): string {
  ensureRelHook();
  return DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    ADD_ATTR: ["target"],
    ALLOWED_URI_REGEXP: ALLOWED_URI,
  });
}

export function parseMarkdown(src: string, resolveImage?: ImageSrcResolver): string {
  if (!src) return "";
  const parser = resolveImage ? buildParser(resolveImage) : defaultParser;
  const html = parser.parse(src, { async: false }) as string;
  return sanitizeHtml(html);
}
