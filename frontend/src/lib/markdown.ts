import { imageUrl } from "./api";

export type ImageSrcResolver = (src: string) => string | null | undefined;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function resolveImageSrc(src: string, resolver?: ImageSrcResolver): string {
  const value = src.trim();
  const resolved = resolver?.(value);
  if (resolved) return resolved;
  const uploaded = /^image:(\d+)$/.exec(value);
  if (uploaded) return imageUrl(Number(uploaded[1]));
  if (/^\/images\/\d+$/.test(value)) return imageUrl(Number(value.split("/").pop()));
  return value;
}

interface ImageTarget {
  src: string;
  width?: number;
  height?: number;
}

function parseImageTarget(raw: string): ImageTarget {
  const value = raw.trim();
  const match = /^(.*?)\s+=(?:(\d+)(?:x(\d+))?|x(\d+))$/.exec(value);
  if (!match) return { src: value };

  const width = match[2] ? Number(match[2]) : undefined;
  const height = match[3] ? Number(match[3]) : match[4] ? Number(match[4]) : undefined;
  return {
    src: match[1].trim(),
    width: width && width > 0 ? width : undefined,
    height: height && height > 0 ? height : undefined,
  };
}

function inlineMarkdown(text: string, resolver?: ImageSrcResolver): string {
  let html = escapeHtml(text);

  html = html.replace(
    /!\[([^\]]*)\]\(([^)]+)\)/g,
    (_, alt: string, target: string) => {
      const { src, width, height } = parseImageTarget(target);
      const size = [
        width ? `width="${width}"` : "",
        height ? `height="${height}"` : "",
      ].filter(Boolean).join(" ");
      const style = width
        ? ` style="max-width:100%;height:auto${height ? `;aspect-ratio:${width}/${height}` : ""}"`
        : "";
      return `<img alt="${alt}" src="${resolveImageSrc(src, resolver)}"${size ? ` ${size}` : ""}${style} loading="lazy" />`;
    },
  );
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/__([^_]+)__/g, "<strong>$1</strong>");
  html = html.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  html = html.replace(/_([^_]+)_/g, "<em>$1</em>");
  html = html.replace(/~~([^~]+)~~/g, "<del>$1</del>");
  html = html.replace(/`([^`]+)`/g, "<code>$1</code>");

  return html;
}

export function parseMarkdown(src: string, resolveImage?: ImageSrcResolver): string {
  const inline = (text: string) => inlineMarkdown(text, resolveImage);
  const lines = src.split("\n");
  const out: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (/^######\s/.test(line)) { out.push(`<h6>${inline(line.slice(7))}</h6>`); i++; continue; }
    if (/^#####\s/.test(line))  { out.push(`<h5>${inline(line.slice(6))}</h5>`); i++; continue; }
    if (/^####\s/.test(line))   { out.push(`<h4>${inline(line.slice(5))}</h4>`); i++; continue; }
    if (/^###\s/.test(line))    { out.push(`<h3>${inline(line.slice(4))}</h3>`); i++; continue; }
    if (/^##\s/.test(line))     { out.push(`<h2>${inline(line.slice(3))}</h2>`); i++; continue; }
    if (/^#\s/.test(line))      { out.push(`<h1>${inline(line.slice(2))}</h1>`); i++; continue; }

    if (/^---+\s*$/.test(line) || /^===+\s*$/.test(line)) { out.push("<hr />"); i++; continue; }

    if (/^>\s?/.test(line)) {
      const buf: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) {
        buf.push(lines[i].replace(/^>\s?/, ""));
        i++;
      }
      out.push(`<blockquote>${buf.map(inline).join("<br />")}</blockquote>`);
      continue;
    }

    if (/^[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i])) {
        items.push(`<li>${inline(lines[i].replace(/^[-*]\s+/, ""))}</li>`);
        i++;
      }
      out.push(`<ul>${items.join("")}</ul>`);
      continue;
    }

    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i])) {
        items.push(`<li>${inline(lines[i].replace(/^\d+\.\s+/, ""))}</li>`);
        i++;
      }
      out.push(`<ol>${items.join("")}</ol>`);
      continue;
    }

    if (/^```/.test(line)) {
      const buf: string[] = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i])) {
        buf.push(escapeHtml(lines[i]));
        i++;
      }
      i++;
      out.push(`<pre><code>${buf.join("\n")}</code></pre>`);
      continue;
    }

    if (line.trim() === "") { i++; continue; }

    const buf: string[] = [line];
    i++;
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !/^#{1,6}\s/.test(lines[i]) &&
      !/^[-*]\s+/.test(lines[i]) &&
      !/^\d+\.\s+/.test(lines[i]) &&
      !/^>\s?/.test(lines[i]) &&
      !/^```/.test(lines[i]) &&
      !/^---+\s*$/.test(lines[i])
    ) {
      buf.push(lines[i]);
      i++;
    }
    out.push(`<p>${buf.map(inline).join("<br />")}</p>`);
  }

  return out.join("\n");
}
