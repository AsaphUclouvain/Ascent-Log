import {
  ChevronDown,
  ClipboardPaste,
  Link2,
  Tag,
  TriangleAlert,
  X,
} from "lucide-react";
import type { ClipboardEvent } from "react";
import type { DescriptionSource } from "@/lib/styleLeetCodeDescriptionHtml";

type ManualEntryField = "url" | "title" | "difficulty";

interface ManualEntryFieldsProps {
  url: string;
  title: string;
  difficulty: string;
  tagsInput: string;
  listSlug: string;
  descriptionHtml: string;
  descriptionSource: DescriptionSource;
  previewHtml: string;
  wordCount: number;
  errors: {
    url: string;
    title: string;
    difficulty: string;
    description: string;
  };
  difficulties: string[];
  lists: { slug: string; label: string }[];
  onUrlChange: (value: string) => void;
  onTitleChange: (value: string) => void;
  onDifficultyChange: (value: string) => void;
  onTagsChange: (value: string) => void;
  onListChange: (value: string) => void;
  onFieldBlur: (field: ManualEntryField) => void;
  onDescriptionPaste: (event: ClipboardEvent<HTMLDivElement>) => void;
  onClearDescription: () => void;
}

export default function ManualEntryFields({
  url,
  title,
  difficulty,
  tagsInput,
  listSlug,
  descriptionHtml,
  descriptionSource,
  previewHtml,
  wordCount,
  errors,
  difficulties,
  lists,
  onUrlChange,
  onTitleChange,
  onDifficultyChange,
  onTagsChange,
  onListChange,
  onFieldBlur,
  onDescriptionPaste,
  onClearDescription,
}: ManualEntryFieldsProps) {
  return (
    <div className="grid md:grid-cols-2 gap-6">
      <div className="space-y-5">
        <div>
          <label className="flex items-center gap-1.5 text-[13px] font-medium text-ink mb-1.5">
            <Link2 className="w-3.5 h-3.5" /> LeetCode URL
          </label>
          <input
            type="text"
            value={url}
            onChange={(e) => onUrlChange(e.target.value)}
            onBlur={() => onFieldBlur("url")}
            placeholder="https://leetcode.com/problems/two-sum/"
            className={`w-full border rounded-md px-3 py-2 text-sm font-mono text-ink focus:outline-none focus:ring-2 focus:ring-[#E8590C]/30 ${
              errors.url ? "border-red-400" : "border-line-strong"
            }`}
          />
          {errors.url && <p className="text-xs text-red-600 mt-1">{errors.url}</p>}
        </div>

        <div>
          <label className="block text-[13px] font-medium text-ink mb-1.5">
            Title
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            onBlur={() => onFieldBlur("title")}
            placeholder="Two Sum"
            className={`w-full border rounded-md px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-[#E8590C]/30 ${
              errors.title ? "border-red-400" : "border-line-strong"
            }`}
          />
          {errors.title && <p className="text-xs text-red-600 mt-1">{errors.title}</p>}
        </div>

        <div>
          <label className="block text-[13px] font-medium text-ink mb-1.5">
            Difficulty
          </label>
          <div className="relative">
            <select
              value={difficulty}
              onChange={(e) => onDifficultyChange(e.target.value)}
              onBlur={() => onFieldBlur("difficulty")}
              className={`w-full appearance-none border rounded-md px-3 py-2 text-sm text-ink bg-white focus:outline-none focus:ring-2 focus:ring-[#E8590C]/30 ${
                errors.difficulty ? "border-red-400" : "border-line-strong"
              }`}
            >
              <option value="">Select…</option>
              {difficulties.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
            <ChevronDown className="w-4 h-4 text-[#8C959F] absolute right-3 top-2.5 pointer-events-none" />
          </div>
          {errors.difficulty && <p className="text-xs text-red-600 mt-1">{errors.difficulty}</p>}
        </div>

        <div>
          <label className="flex items-center gap-1.5 text-[13px] font-medium text-ink mb-1.5">
            <Tag className="w-3.5 h-3.5" /> Tags <span className="normal-case text-[#8C959F] font-normal">(optional, comma-separated)</span>
          </label>
          <input
            type="text"
            value={tagsInput}
            onChange={(e) => onTagsChange(e.target.value)}
            placeholder="Sliding Window, Two Pointers"
            className="w-full border border-line-strong rounded-md px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-[#E8590C]/30"
          />
        </div>

        <div>
          <label className="block text-[13px] font-medium text-ink mb-1.5">
            List
          </label>
          <div className="relative">
            <select
              value={listSlug}
              onChange={(e) => onListChange(e.target.value)}
              className="w-full appearance-none border border-line-strong rounded-md px-3 py-2 text-sm text-ink bg-white focus:outline-none focus:ring-2 focus:ring-[#E8590C]/30"
            >
              {lists.map((list) => (
                <option key={list.slug} value={list.slug}>{list.label}</option>
              ))}
            </select>
            <ChevronDown className="w-4 h-4 text-[#8C959F] absolute right-3 top-2.5 pointer-events-none" />
          </div>
        </div>
      </div>

      <div className="flex flex-col">
        <label className="flex items-center gap-1.5 text-[13px] font-medium text-ink mb-1.5">
          <ClipboardPaste className="w-3.5 h-3.5" /> Problem statement
        </label>

        {!descriptionHtml ? (
          <div
            onPaste={onDescriptionPaste}
            tabIndex={0}
            role="textbox"
            aria-label="Paste the problem statement"
            className={`flex-1 min-h-[220px] w-full border rounded-md px-4 py-4 flex items-center justify-center text-center focus:outline-none focus:ring-2 focus:ring-[#E8590C]/30 cursor-text ${
              errors.description ? "border-red-400" : "border-line-strong border-dashed"
            }`}
          >
            <span className="flex flex-col items-center gap-2 text-[#AFB8C1]" title="Click, then paste the statement (Ctrl/⌘+V). Formatting is kept. Statement only, never a solution.">
              <ClipboardPaste className="w-9 h-9" strokeWidth={1.3} />
              <span className="text-[13px] text-[#8C959F]">Paste statement</span>
            </span>
          </div>
        ) : (
          <div className="flex-1 flex flex-col border border-line-strong rounded-md overflow-hidden">
            <div className="flex items-center justify-between bg-[#F6F8FA] border-b border-line px-3 py-1.5">
              <span className="font-mono text-[11px] text-[#8C959F] uppercase tracking-wide">
                Preview · {descriptionSource}
              </span>
              <button
                type="button"
                onClick={onClearDescription}
                className="flex items-center gap-1 text-xs text-ink-muted hover:text-ink"
              >
                <X className="w-3 h-3" /> Clear &amp; repaste
              </button>
            </div>
            <div
              className="flex-1 min-h-[220px] max-h-[420px] overflow-y-auto mt-2 bg-paper border border-line rounded-xl p-4 break-words prose-stone"
              dangerouslySetInnerHTML={{ __html: previewHtml }}
            />
          </div>
        )}

        <div className="flex items-center justify-between mt-1.5">
          {errors.description ? (
            <p className="text-xs text-red-600">{errors.description}</p>
          ) : <span />}
          <p className="font-mono text-[11px] text-[#8C959F]">{wordCount} words</p>
        </div>
      </div>
    </div>
  );
}
