"use client";

import { useMemo } from "react";
import { parseMarkdown, type ImageSrcResolver } from "@/lib/markdown";
import { useCopyCode } from "./useCopyCode";

interface MarkdownProps {
  /** Markdown source. */
  value: string;
  className?: string;
  /** Lets the editor show images that are not uploaded yet. */
  resolveImage?: ImageSrcResolver;
}

/**
 * The one Markdown renderer in the app: `marked` (CommonMark + GFM), code
 * highlighted by highlight.js, sanitized by DOMPurify. Styles live under
 * `.markdown-preview` in globals.css.
 */
export default function Markdown({ value, className = "", resolveImage }: MarkdownProps) {
  const html = useMemo(() => parseMarkdown(value, resolveImage), [value, resolveImage]);
  const onClick = useCopyCode();

  return (
    <div
      className={`markdown-preview ${className}`}
      onClick={onClick}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
