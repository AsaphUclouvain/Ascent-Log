"use client";

import { useMemo, type CSSProperties } from "react";
import { codeBlockHtml } from "@/lib/highlight";
import { useCopyCode } from "./useCopyCode";

interface CodeBlockProps {
  code: string;
  /** A language name, alias or file name ("python", "py", "solution.py"). Guessed when left out. */
  language?: string | null;
  className?: string;
  /** Cap the height and scroll inside, e.g. "200px". */
  maxHeight?: string;
  /** Wrap long lines instead of scrolling sideways. */
  wrap?: boolean;
}

/** The one code block in the app. Fenced blocks in Markdown render the same HTML. */
export default function CodeBlock({ code, language, className = "", maxHeight, wrap = false }: CodeBlockProps) {
  const html = useMemo(() => codeBlockHtml(code, language), [code, language]);
  const onClick = useCopyCode();

  return (
    <div
      className={`code-block-host ${wrap ? "code-block-host--wrap" : ""} ${className}`}
      style={maxHeight ? ({ "--code-max-h": maxHeight } as CSSProperties) : undefined}
      onClick={onClick}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
