"use client";

import { useMemo } from "react";
import { parseMarkdown } from "@/lib/markdown";

interface MarkdownPreviewProps {
  value: string;
  className?: string;
}

export default function MarkdownPreview({ value, className = "" }: MarkdownPreviewProps) {
  const html = useMemo(() => parseMarkdown(value), [value]);

  return (
    <div
      className={`markdown-preview prose-sm ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
