"use client";

import { useMemo, useRef, type CSSProperties, type KeyboardEvent } from "react";
import { highlightCode, lineCount, lineNumberWidth } from "@/lib/highlight";

type CodeEditorProps = {
  value: string;
  onChange: (value: string) => void;
  height: string;
  width: string;
  rows?: number;
  /** Language for the colours: a name, alias or file name ("python", "sql", "solution.py"). */
  language?: string;
  placeholder?: string;
};

/**
 * A plain textarea with a highlighted copy of the same text drawn behind it.
 * The textarea's own text is transparent, so you see the colours and type
 * into a normal textarea (undo, selection and paste all stay native).
 * Both layers share the `.code-editor__layer` font, padding and tab size.
 * Line numbers sit in their own column on the left, outside the textarea,
 * so they are never part of the code; they follow its vertical scroll.
 */
export default function CodeEditor({
  value,
  onChange,
  height,
  width,
  rows,
  language = "python",
  placeholder,
}: CodeEditorProps) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const layerRef = useRef<HTMLPreElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  // The trailing newline keeps the last empty line the same height in both layers.
  const html = useMemo(() => highlightCode(value, language, false).html + "\n", [value, language]);
  const lines = lineCount(value);
  const numbers = useMemo(() => Array.from({ length: lines }, (_, i) => i + 1).join("\n"), [lines]);

  const syncScroll = () => {
    const ta = ref.current;
    const layer = layerRef.current;
    if (!ta || !layer) return;
    layer.scrollTop = ta.scrollTop;
    layer.scrollLeft = ta.scrollLeft;
    if (gutterRef.current) gutterRef.current.scrollTop = ta.scrollTop;
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Tab") {
      e.preventDefault();
      const start = e.currentTarget.selectionStart;
      const end = e.currentTarget.selectionEnd;
      onChange(value.slice(0, start) + "\t" + value.slice(end));
      requestAnimationFrame(() => {
        const cursor = start + 1;
        ref.current?.setSelectionRange(cursor, cursor);
      });
      return;
    }
    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;

    const { selectionStart, selectionEnd } = e.currentTarget;
    const beforeCursor = value.slice(0, selectionStart);
    const currentLine = beforeCursor.slice(beforeCursor.lastIndexOf("\n") + 1);
    let indent = currentLine.match(/^[\t ]*/)?.[0] ?? "";
    // After a line ending in ":" or "{" (Python blocks, C-style braces), indent one more level.
    if (/[:{[(]\s*$/.test(currentLine)) indent += indent.includes("\t") || !indent ? "\t" : "    ";

    e.preventDefault();
    const insertion = `\n${indent}`;
    onChange(value.slice(0, selectionStart) + insertion + value.slice(selectionEnd));
    requestAnimationFrame(() => {
      const cursor = selectionStart + insertion.length;
      ref.current?.setSelectionRange(cursor, cursor);
    });
  };

  return (
    <div
      className={`code-editor flex w-full overflow-hidden rounded-[10px] ${height === "full" ? "h-full" : ""}`}
      style={{
        ...(height === "full" ? {} : { height }),
        ...(width === "full" ? {} : { width }),
        ...({ "--ln-w": lineNumberWidth(lines) } as CSSProperties),
      }}
    >
      <div ref={gutterRef} aria-hidden="true" className="code-editor__gutter" data-testid="code-editor-gutter">
        <pre className="code-editor__layer">{numbers}</pre>
      </div>
      <div className="relative h-full min-w-0 flex-1">
        <pre ref={layerRef} aria-hidden="true" className="code-editor__layer code-editor__colors">
          <code className="hljs" dangerouslySetInnerHTML={{ __html: html }} />
        </pre>
        <textarea
          ref={ref}
          value={value}
          onChange={(e) => onChange(e.currentTarget.value)}
          onKeyDown={handleKeyDown}
          onScroll={syncScroll}
          placeholder={placeholder}
          rows={rows || 14}
          wrap="off"
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          className="code-editor__layer code-editor__input"
        />
      </div>
    </div>
  );
}
