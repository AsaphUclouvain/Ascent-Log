import { useRef, type KeyboardEvent } from "react";

type CodeEditorProps = {
  value: string;
  onChange: (value: string) => void;
  height: string;
  width: string;
  rows?: number;
};

export default function CodeEditor(
  {
    value,
    onChange,
    height,
    width,
    rows
  }: CodeEditorProps) {
  const ref = useRef<HTMLTextAreaElement>(null);

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab'){
        e.preventDefault();

        const start = e.currentTarget.selectionStart;
        const end = e.currentTarget.selectionEnd;

        const nextValue = value.slice(0, start) + '\t' + value.slice(end);
        onChange(nextValue);

        requestAnimationFrame(() => {
            const cursor = start + 1;
            ref.current?.setSelectionRange(cursor, cursor);
        });
    }
    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;

    const textarea = e.currentTarget;
    const { selectionStart, selectionEnd } = textarea;
    const beforeCursor = value.slice(0, selectionStart);
    const currentLine = beforeCursor.slice(beforeCursor.lastIndexOf("\n") + 1);
    const indent = currentLine.match(/^[\t ]*/)?.[0] ?? "";

    e.preventDefault();

    const insertion = `\n${indent}`;
    const nextValue =
      value.slice(0, selectionStart) + insertion + value.slice(selectionEnd);

    onChange(nextValue);

    requestAnimationFrame(() => {
      const cursor = selectionStart + insertion.length;
      ref.current?.setSelectionRange(cursor, cursor);
    });
  };

  return (
    <textarea
      ref={ref}
      value={value}
      onChange={(e) => onChange(e.currentTarget.value)}
      onKeyDown={handleKeyDown}
      className="h-full w-full resize-none overflow-y-auto bg-black p-3 text-sm text-white leading-relaxed outline-none mono caret-white"
      style={{
        ...(height === "full" ? {} : { height }),
        ...(width === "full" ? {} : { width }),
      }}
      rows={rows || 14}
      spellCheck={false}
    />
  );
}