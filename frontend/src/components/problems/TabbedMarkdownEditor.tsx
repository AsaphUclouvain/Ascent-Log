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
  className?: string;
  imageController: MarkdownImageController;
  /** Focus the open tab's field on mount. Switching tabs always focuses the new tab's field. */
  focusOnMount?: boolean;
  /** A control at the right end of the tab bar. */
  action?: React.ReactNode;
  /** Rendered as is between the tab bar and the field (it brings its own frame, or nothing). */
  notice?: React.ReactNode;
}

export default function TabbedMarkdownEditor({
  tabs,
  defaultTabId,
  warn = false,
  className = "",
  imageController,
  focusOnMount = false,
  action,
  notice,
}: TabbedMarkdownEditorProps) {
  const [activeTabId, setActiveTabId] = useState(defaultTabId ?? tabs[0]?.id);
  const [switched, setSwitched] = useState(false);
  const active = tabs.find(t => t.id === activeTabId) ?? tabs[0];

  if (!active) return null;

  return (
    <div className={`flex min-h-0 flex-1 flex-col rounded-lg border bg-surface overflow-hidden ${warn ? "border-amber-300" : "border-line"} ${className}`}>
      <div className="flex items-end gap-1 px-3 border-b border-line overflow-x-auto bg-surface-2">
        {tabs.map(t => {
          const isActive = t.id === active.id;
          return (
            <button
              key={t.id}
              onClick={() => {
                setActiveTabId(t.id);
                setSwitched(true);
              }}
              className={`group relative flex items-center gap-2 px-2.5 py-2 text-[13px] whitespace-nowrap transition-colors
                ${isActive ? "text-ink font-semibold" : "text-ink-muted hover:text-ink"}`}
            >
              {isActive && <span className="absolute bottom-0 left-2 right-2 h-[2px] bg-accent" />}
              <span>{t.label}</span>
            </button>
          );
        })}
        {action && <div className="ml-auto flex shrink-0 items-center self-center py-1 pl-2">{action}</div>}
      </div>

      {notice}

      <div className="flex min-h-0 flex-1 flex-col p-3">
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
            autoFocus={focusOnMount || switched}
            imageController={imageController}
          />
        }
      </div>
    </div>
  );
}