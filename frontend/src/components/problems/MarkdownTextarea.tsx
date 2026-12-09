"use client";

import { useState, useRef, useCallback, useEffect, ChangeEvent, KeyboardEvent, useMemo, ReactNode } from "react";
import { parseMarkdown } from "@/lib/markdown";
import type { MarkdownImageController } from "@/hooks/useMarkdownImages";
import { VscPreview, VscOpenPreview } from "react-icons/vsc";
import { HiOutlineDocumentSearch, HiOutlinePhotograph } from "react-icons/hi";


type MarkKey = "bold" | "italic";
type TabView = "editor" | "preview" | "splitted";

const MARKS: Record<MarkKey, { token: string; label: string; icon: string }> = {
  bold:   { token: "**", label: "Bold (Ctrl/Cmd+B)" , icon: "B" },
  italic: { token: "_",  label: "Italic (Ctrl/Cmd+I)", icon: "I" },
  
};

const VIEWS: Record<TabView, ReactNode> = {
  editor: <HiOutlineDocumentSearch/>, 
  preview: <VscPreview/>,
  splitted: <VscOpenPreview/>,
};

interface MarkdownTextareaProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  height?: number | "full";
  autoFocus?: boolean;
  imageController: MarkdownImageController;
}

export default function MarkdownTextarea({
  value,
  onChange,
  placeholder,
  className = "",
  height = 220,
  autoFocus,
  imageController,
}: MarkdownTextareaProps) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const html = useMemo(
    () => parseMarkdown(value, imageController.resolveSrc),
    [value, imageController.resolveSrc],
  );
  const [currentTabView, setCurrentTabView]= useState("editor");
  const { addImage, loading: uploadingImage, error: imageError } = imageController;

  const valueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  useEffect(() => { valueRef.current = value; }, [value]);
  useEffect(() => { onChangeRef.current = onChange; }, [onChange]);

  const insertSnippet = useCallback((snippet: string, start: number, end: number) => {
    const current = valueRef.current;
    const from = Math.max(0, Math.min(start, current.length));
    const to = Math.max(from, Math.min(end, current.length));
    const before = current.slice(0, from);
    const after = current.slice(to);
    const prefix = before.length > 0 && !before.endsWith("\n") ? "\n" : "";
    const insertion = `${prefix}${snippet}\n`;

    onChangeRef.current(before + insertion + after);
    setCurrentTabView("editor");
    requestAnimationFrame(() => {
      const target = ref.current;
      if (!target) return;
      const pos = from + insertion.length;
      target.focus();
      target.setSelectionRange(pos, pos);
    });
  }, []);

  const handleImageSelected = useCallback(async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const el = ref.current;
    const start = el?.selectionStart ?? valueRef.current.length;
    const end = el?.selectionEnd ?? valueRef.current.length;

    try {
      const image = await addImage(file);
      const displayWidth = image.width ? Math.min(image.width, 640) : 640;
      insertSnippet(`![${image.alt}](${image.token} =${displayWidth})`, start, end);
    } catch {
      return;
    }
  }, [addImage, insertSnippet]);

  const applyMark = useCallback((mark: MarkKey) => {
    const el = ref.current;
    if (!el) return;
    const { token } = MARKS[mark];
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const before = value.slice(0, start);
    const selected = value.slice(start, end);
    const after = value.slice(end);

    const isWrapped = before.endsWith(token) && after.startsWith(token);

    let next: string, selStart: number, selEnd: number;

    if (isWrapped) {
      next = before.slice(0, -token.length) + selected + after.slice(token.length);
      selStart = start - token.length;
      selEnd = end - token.length;
    } else if (selected.length > 0) {
      next = before + token + selected + token + after;
      selStart = start + token.length;
      selEnd = end + token.length;
    } else {
      next = before + token + token + after;
      selStart = start + token.length;
      selEnd = selStart;
    }

    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(selStart, selEnd);
    });
  }, [value, onChange]);

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const mod = e.metaKey || e.ctrlKey;
    if (!mod) return;
    if (e.key.toLowerCase() === "b") { e.preventDefault(); applyMark("bold"); }
    else if (e.key.toLowerCase() === "i") { e.preventDefault(); applyMark("italic"); }
  };

  return (
    <div className={`flex min-h-0 w-full flex-col ${height === "full" ? "h-full" : ""}`}>
      <div className="flex shrink-0 items-center justify-between gap-1 mb-1.5">
        <div className="flex shrink-0 gap-1 mb-1.5">
          {(Object.keys(MARKS) as MarkKey[]).map((key) => (
            <button
              key={key}
              type="button"
              title={MARKS[key].label}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyMark(key)}
              className={`w-6 h-6 flex items-center justify-center rounded-md border border-line bg-paper text-[11px] mono text-ink-muted hover:bg-white hover:text-ink transition-colors ${key === "italic" ? "italic" : "font-bold"}`}
            >
              {MARKS[key].icon}
            </button>
          ))}
          <button
            type="button"
            title="Insert image (edit =WxH in the markdown for pixel size)"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => fileInputRef.current?.click()}
            disabled={uploadingImage}
            className="w-6 h-6 flex items-center justify-center rounded-md border border-line bg-paper text-ink-muted hover:bg-white hover:text-ink transition-colors disabled:cursor-wait disabled:opacity-60"
          >
            {uploadingImage
              ? <span className="h-3 w-3 animate-spin rounded-full border border-ink-muted border-t-transparent" />
              : <HiOutlinePhotograph size={14} />}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/gif,image/webp,image/bmp"
            className="hidden"
            onChange={handleImageSelected}
          />
        </div>
        <div className="flex shrink-0 gap-1 mb-1.5">
          {(Object.keys(VIEWS) as TabView[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setCurrentTabView(key)}
              className={`w-6 h-6 flex items-center justify-center rounded-md border border-line bg-paper text-ink-muted hover:bg-white hover:text-ink transition-colors`}
            >
              {VIEWS[key]}
            </button>
          ))}
        </div>
      </div>
      {imageError && (
        <p className="mb-1.5 shrink-0 text-[11px] text-red-600">{imageError}</p>
      )}
      {
        currentTabView === 'editor' && (
          <div
            className="flex-1 min-h-0 overflow-hidden border border-line rounded-[14px] bg-white"
            style={height === "full" ? undefined : { height }}
          >
              <textarea
                ref={ref}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={placeholder}
                autoFocus={autoFocus}
                className="w-full h-full resize-none overflow-y-auto bg-transparent p-3 text-sm leading-relaxed outline-none mono caret-ink selection:bg-ink/10"
              />
          </div>
        )
      }
      {
        currentTabView === 'preview' && (
          <div
            className="flex-1 min-h-0 overflow-hidden border border-line rounded-[14px] bg-white"
            style={height === "full" ? undefined : { height }}
          >
              <div
                className="w-full h-full overflow-y-auto p-3 text-sm leading-relaxed border border-line markdown-preview"
                dangerouslySetInnerHTML={{ __html: html}}
              />
          </div>
        )
      }{
        currentTabView === 'splitted' && (
          <div
            className="flex-1 grid grid-cols-2 gap-0 min-h-0 overflow-hidden border border-line rounded-[14px] bg-white"
            style={height === "full" ? undefined : { height }}
          >
              <textarea
                ref={ref}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={placeholder}
                autoFocus={autoFocus}
                className="h-full resize-none overflow-y-auto bg-transparent p-3 text-sm leading-relaxed outline-none mono caret-ink selection:bg-ink/10"
              />
              <div
                className="h-full overflow-y-auto p-3 text-sm leading-relaxed border border-line markdown-preview"
                dangerouslySetInnerHTML={{ __html: html}}
              />
          </div>
        )
      }
    </div>
  );
}