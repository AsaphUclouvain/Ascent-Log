"use client";

import { useState, useRef, useCallback, useEffect, type ChangeEvent, type KeyboardEvent, type ReactNode } from "react";
import {
  Bold, Italic, Strikethrough, Code, SquareCode, Link, ImagePlus, List, Heading2,
  Ellipsis, ListOrdered, ListTodo, Quote, Table, Minus, PenLine, Eye, Columns2,
} from "lucide-react";
import Markdown from "@/components/markdown/Markdown";
import type { MarkdownImageController } from "@/hooks/useMarkdownImages";
import { CODE_BLOCK_LANGUAGES, languageLabel, resolveLanguage } from "@/lib/highlight";
import {
  continueList, insertBlock, insertCodeBlock, insertLink, toggleInline, toggleLinePrefix,
  type Edit, type InlineMark, type LineMark, type BlockKind,
} from "@/lib/markdownEditing";

type TabView = "editor" | "preview" | "splitted";
type Menu = "code" | "more" | null;

const VIEWS: { key: TabView; label: string; icon: ReactNode }[] = [
  { key: "editor", label: "Write", icon: <PenLine size={13} /> },
  { key: "preview", label: "Preview", icon: <Eye size={13} /> },
  { key: "splitted", label: "Side by side", icon: <Columns2 size={13} /> },
];

const MORE_ITEMS: { label: string; icon: ReactNode; line?: LineMark; block?: BlockKind }[] = [
  { label: "Numbered list", icon: <ListOrdered size={14} />, line: "ol" },
  { label: "Task list", icon: <ListTodo size={14} />, line: "task" },
  { label: "Quote", icon: <Quote size={14} />, line: "quote" },
  { label: "Table", icon: <Table size={14} />, block: "table" },
  { label: "Divider", icon: <Minus size={14} />, block: "hr" },
];

const btn =
  "w-6 h-6 flex items-center justify-center rounded-md text-ink-muted hover:bg-paper hover:text-ink transition-colors disabled:opacity-40 disabled:pointer-events-none";
const menuItem =
  "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[12px] text-ink hover:bg-paper";

function Divider() {
  return <span className="mx-0.5 h-4 w-px bg-line" aria-hidden="true" />;
}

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
  const toolbarRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<TabView>("editor");
  const [menu, setMenu] = useState<Menu>(null);
  const { addImage, loading: uploadingImage, error: imageError, resolveSrc } = imageController;

  const valueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  useEffect(() => { valueRef.current = value; }, [value]);
  useEffect(() => { onChangeRef.current = onChange; }, [onChange]);

  // Close an open menu on a click outside the toolbar or on Escape.
  useEffect(() => {
    if (!menu) return;
    const onDown = (e: MouseEvent) => {
      if (!toolbarRef.current?.contains(e.target as Node)) setMenu(null);
    };
    const onKey = (e: globalThis.KeyboardEvent) => { if (e.key === "Escape") setMenu(null); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  /** Runs a text edit on the current selection and puts the selection where the edit says. */
  const run = useCallback((edit: (text: string, start: number, end: number) => Edit | null) => {
    const el = ref.current;
    const text = valueRef.current;
    const start = el?.selectionStart ?? text.length;
    const end = el?.selectionEnd ?? text.length;
    const result = edit(text, start, end);
    setMenu(null);
    if (!result) return false;
    valueRef.current = result.value;
    onChangeRef.current(result.value);
    requestAnimationFrame(() => {
      const target = ref.current;
      if (!target) return;
      target.focus();
      target.setSelectionRange(result.start, result.end);
    });
    return true;
  }, []);

  const inline = (mark: InlineMark) => run((t, s, e) => toggleInline(t, s, e, mark));
  const line = (mark: LineMark) => run((t, s, e) => toggleLinePrefix(t, s, e, mark));
  const block = (kind: BlockKind) => run((t, s, e) => insertBlock(t, s, e, kind));
  const codeBlock = (lang: string) => run((t, s, e) => insertCodeBlock(t, s, e, lang));
  const link = () => run(insertLink);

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
      const snippet = `![${image.alt}](${image.token} =${displayWidth})`;
      run((text) => {
        const before = text.slice(0, start);
        const after = text.slice(end);
        const prefix = before.length > 0 && !before.endsWith("\n") ? "\n" : "";
        const insertion = `${prefix}${snippet}\n`;
        const pos = start + insertion.length;
        return { value: before + insertion + after, start: pos, end: pos };
      });
      if (view === "preview") setView("editor");
    } catch {
      return;
    }
  }, [addImage, run, view]);

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && !e.metaKey && !e.ctrlKey) {
      if (run(continueList)) e.preventDefault();
      return;
    }
    const mod = e.metaKey || e.ctrlKey;
    if (!mod) return;
    const key = e.key.toLowerCase();
    if (key === "b") { e.preventDefault(); inline("bold"); }
    else if (key === "i") { e.preventDefault(); inline("italic"); }
    else if (key === "e") { e.preventDefault(); inline("code"); }
    else if (key === "k") { e.preventDefault(); link(); }
    else if (key === "x" && e.shiftKey) { e.preventDefault(); inline("strike"); }
  };

  const editing = view !== "preview";
  const boxStyle = height === "full" ? undefined : { height };
  const textarea = (
    <textarea
      ref={ref}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={handleKeyDown}
      placeholder={placeholder}
      autoFocus={autoFocus}
      spellCheck
      className="w-full h-full resize-none overflow-y-auto bg-transparent p-3 text-sm leading-relaxed outline-none mono caret-ink selection:bg-ink/10"
    />
  );
  const preview = (
    <div className="h-full overflow-y-auto p-3 text-sm leading-relaxed">
      {value.trim()
        ? <Markdown value={value} resolveImage={resolveSrc} />
        : <p className="text-ink-muted italic">Nothing to preview yet.</p>}
    </div>
  );

  return (
    <div className={`flex min-h-0 w-full flex-col ${height === "full" ? "h-full" : ""} ${className}`}>
      <div ref={toolbarRef} className="mb-1.5 flex shrink-0 flex-wrap items-center justify-between gap-1">
        <div className="flex flex-wrap items-center gap-0.5" role="toolbar" aria-label="Formatting">
          <button type="button" className={btn} disabled={!editing} title="Heading" onMouseDown={(e) => e.preventDefault()} onClick={() => line("heading")}><Heading2 size={14} /></button>
          <button type="button" className={btn} disabled={!editing} title="Bold (Ctrl/Cmd+B)" onMouseDown={(e) => e.preventDefault()} onClick={() => inline("bold")}><Bold size={14} /></button>
          <button type="button" className={btn} disabled={!editing} title="Italic (Ctrl/Cmd+I)" onMouseDown={(e) => e.preventDefault()} onClick={() => inline("italic")}><Italic size={14} /></button>
          <button type="button" className={btn} disabled={!editing} title="Strikethrough (Ctrl/Cmd+Shift+X)" onMouseDown={(e) => e.preventDefault()} onClick={() => inline("strike")}><Strikethrough size={14} /></button>
          <Divider />
          <button type="button" className={btn} disabled={!editing} title="Inline code (Ctrl/Cmd+E)" onMouseDown={(e) => e.preventDefault()} onClick={() => inline("code")}><Code size={14} /></button>
          <div className="relative">
            <button
              type="button"
              className={`${btn} ${menu === "code" ? "bg-paper text-ink" : ""}`}
              disabled={!editing}
              title="Code block"
              aria-haspopup="menu"
              aria-expanded={menu === "code"}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setMenu(menu === "code" ? null : "code")}
            >
              <SquareCode size={14} />
            </button>
            {menu === "code" && (
              <div role="menu" className="absolute left-0 top-7 z-30 w-36 rounded-lg border border-line bg-white p-1 shadow-lg">
                <div className="px-2 pb-1 pt-0.5 mono text-[10px] uppercase tracking-wider text-ink-muted">Code block</div>
                {CODE_BLOCK_LANGUAGES.map((lang) => (
                  <button key={lang} type="button" role="menuitem" className={menuItem} onMouseDown={(e) => e.preventDefault()} onClick={() => codeBlock(lang)}>
                    {lang === "text" ? "Plain text" : languageLabel(resolveLanguage(lang))}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button type="button" className={btn} disabled={!editing} title="Link (Ctrl/Cmd+K)" onMouseDown={(e) => e.preventDefault()} onClick={link}><Link size={14} /></button>
          <button
            type="button"
            className={btn}
            title="Insert image (edit =WxH in the markdown for pixel size)"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => fileInputRef.current?.click()}
            disabled={uploadingImage}
          >
            {uploadingImage
              ? <span className="h-3 w-3 animate-spin rounded-full border border-ink-muted border-t-transparent" />
              : <ImagePlus size={14} />}
          </button>
          <Divider />
          <button type="button" className={btn} disabled={!editing} title="Bulleted list" onMouseDown={(e) => e.preventDefault()} onClick={() => line("ul")}><List size={14} /></button>
          <div className="relative">
            <button
              type="button"
              className={`${btn} ${menu === "more" ? "bg-paper text-ink" : ""}`}
              disabled={!editing}
              title="More formatting"
              aria-haspopup="menu"
              aria-expanded={menu === "more"}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setMenu(menu === "more" ? null : "more")}
            >
              <Ellipsis size={14} />
            </button>
            {menu === "more" && (
              <div role="menu" className="absolute left-0 top-7 z-30 w-40 rounded-lg border border-line bg-white p-1 shadow-lg">
                {MORE_ITEMS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    role="menuitem"
                    className={menuItem}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => (item.line ? line(item.line) : item.block && block(item.block))}
                  >
                    <span className="text-ink-muted">{item.icon}</span>{item.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/gif,image/webp,image/bmp"
            className="hidden"
            onChange={handleImageSelected}
          />
        </div>
        <div className="flex shrink-0 items-center gap-0.5 rounded-md border border-line bg-paper p-0.5" role="tablist" aria-label="View">
          {VIEWS.map(({ key, label, icon }) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={view === key}
              title={label}
              onClick={() => { setView(key); setMenu(null); }}
              className={`w-6 h-5 flex items-center justify-center rounded transition-colors ${view === key ? "bg-white text-ink shadow-sm" : "text-ink-muted hover:text-ink"}`}
            >
              {icon}
            </button>
          ))}
        </div>
      </div>
      {imageError && <p className="mb-1.5 shrink-0 text-[11px] text-red-600">{imageError}</p>}
      {view === "editor" && (
        <div className="flex-1 min-h-0 overflow-hidden border border-line rounded-[14px] bg-white" style={boxStyle}>
          {textarea}
        </div>
      )}
      {view === "preview" && (
        <div className="flex-1 min-h-0 overflow-hidden border border-line rounded-[14px] bg-white" style={boxStyle}>
          {preview}
        </div>
      )}
      {view === "splitted" && (
        <div className="flex-1 grid grid-cols-2 min-h-0 overflow-hidden border border-line rounded-[14px] bg-white divide-x divide-line" style={boxStyle}>
          {textarea}
          {preview}
        </div>
      )}
    </div>
  );
}
