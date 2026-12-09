"use client";

import { useState } from "react";
import MarkdownTextarea from "./MarkdownTextarea";
import CodeEditor from "./CodeEditor"
import type { MarkdownImageController } from "@/hooks/useMarkdownImages";

export interface EditorTab {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  code?: boolean;
  /** Language for a code tab's colours ("python", "sql"…). */
  language?: string;
}

interface TabbedMarkdownEditorProps {
  tabs: EditorTab[];
  defaultTabId?: string;
  warn?: boolean;
  height?: number;
  className?: string;
  showPreview?: boolean;
  imageController: MarkdownImageController;
}

export default function TabbedMarkdownEditor({
  tabs,
  defaultTabId,
  warn = false,
  height = 220,
  className = "",
  showPreview = false,
  imageController,
}: TabbedMarkdownEditorProps) {
  const [activeTabId, setActiveTabId] = useState(defaultTabId ?? tabs[0]?.id);
  const active = tabs.find(t => t.id === activeTabId) ?? tabs[0];

  if (!active) return null;

  return (
    <div className={`flex min-h-0 flex-1 flex-col rounded-[14px] border bg-white overflow-hidden animate-fade-in-up stagger-1 hover-lift ${warn ? "border-amber-200" : "border-line"} ${className}`}>
      <div className="mt-4 flex items-end gap-0 px-3 overflow-scroll">
        {tabs.map(t => {
          const isActive = t.id === active.id;
          return (
            <button
              key={t.id}
              onClick={() => setActiveTabId(t.id)}
              className={`group relative flex items-center gap-2 px-3.5 py-2.5 text-[12.5px] border mono whitespace-nowrap transition-colors
                ${isActive ? "border-b-0 bg-white text-ink" : "bg-paper text-ink-muted hover:bg-white/60 hover:text-ink"}`}
            >
              {isActive && <span className="absolute top-0 left-0 right-0 h-[2px] bg-ink" />}
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      <div className="flex min-h-0 flex-1 flex-col p-4">
        {
          active.code ? <CodeEditor
            key={active.id}
            value={active.value}
            onChange={active.onChange}
            height="full"
            width="full"
            language={active.language}
            placeholder={active.placeholder}
          /> : <MarkdownTextarea
            key={active.id}
            value={active.value}
            onChange={active.onChange}
            placeholder={active.placeholder}
            height="full"
            autoFocus
            imageController={imageController}
          />
        }
      </div>
    </div>
  );
}