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
          <label className="flex items-center gap-1.5 text-xs font-medium text-stone-600 uppercase tracking-wide mb-1.5">
            <Link2 className="w-3.5 h-3.5" /> LeetCode URL
          </label>
          <input
            type="text"
            value={url}
            onChange={(e) => onUrlChange(e.target.value)}
            onBlur={() => onFieldBlur("url")}
            placeholder="https://leetcode.com/problems/two-sum/"
            className={`w-full border rounded-sm px-3 py-2 text-sm font-mono text-stone-800 focus:outline-none focus:ring-2 focus:ring-teal-600 ${
              errors.url ? "border-red-400" : "border-stone-300"
            }`}
          />
          {errors.url && <p className="text-xs text-red-600 mt-1">{errors.url}</p>}
        </div>

        <div>
          <label className="block text-xs font-medium text-stone-600 uppercase tracking-wide mb-1.5">
            Title
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            onBlur={() => onFieldBlur("title")}
            placeholder="Two Sum"
            className={`w-full border rounded-sm px-3 py-2 text-sm text-stone-800 focus:outline-none focus:ring-2 focus:ring-teal-600 ${
              errors.title ? "border-red-400" : "border-stone-300"
            }`}
          />
          {errors.title && <p className="text-xs text-red-600 mt-1">{errors.title}</p>}
        </div>

        <div>
          <label className="block text-xs font-medium text-stone-600 uppercase tracking-wide mb-1.5">
            Difficulty
          </label>
          <div className="relative">
            <select
              value={difficulty}
              onChange={(e) => onDifficultyChange(e.target.value)}
              onBlur={() => onFieldBlur("difficulty")}
              className={`w-full appearance-none border rounded-sm px-3 py-2 text-sm text-stone-800 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600 ${
                errors.difficulty ? "border-red-400" : "border-stone-300"
              }`}
            >
              <option value="">Select…</option>
              {difficulties.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
            <ChevronDown className="w-4 h-4 text-stone-400 absolute right-3 top-2.5 pointer-events-none" />
          </div>
          {errors.difficulty && <p className="text-xs text-red-600 mt-1">{errors.difficulty}</p>}
        </div>

        <div>
          <label className="flex items-center gap-1.5 text-xs font-medium text-stone-600 uppercase tracking-wide mb-1.5">
            <Tag className="w-3.5 h-3.5" /> Tags <span className="normal-case text-stone-400 font-normal">(optional, comma-separated)</span>
          </label>
          <input
            type="text"
            value={tagsInput}
            onChange={(e) => onTagsChange(e.target.value)}
            placeholder="Sliding Window, Two Pointers"
            className="w-full border border-stone-300 rounded-sm px-3 py-2 text-sm text-stone-800 focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-stone-600 uppercase tracking-wide mb-1.5">
            List
          </label>
          <div className="relative">
            <select
              value={listSlug}
              onChange={(e) => onListChange(e.target.value)}
              className="w-full appearance-none border border-stone-300 rounded-sm px-3 py-2 text-sm text-stone-800 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
            >
              {lists.map((list) => (
                <option key={list.slug} value={list.slug}>{list.label}</option>
              ))}
            </select>
            <ChevronDown className="w-4 h-4 text-stone-400 absolute right-3 top-2.5 pointer-events-none" />
          </div>
        </div>
      </div>

      <div className="flex flex-col">
        <label className="flex items-center gap-1.5 text-xs font-medium text-stone-600 uppercase tracking-wide mb-1.5">
          <ClipboardPaste className="w-3.5 h-3.5" /> Problem statement
        </label>
        <div className="flex items-start gap-2 border border-amber-300 bg-amber-50 rounded-sm px-3 py-2 mb-2">
          <TriangleAlert className="w-3.5 h-3.5 text-amber-700 mt-0.5 shrink-0" />
          <p className="text-xs text-amber-800 leading-relaxed">
            Paste the problem statement only — never a solution or your own code.
          </p>
        </div>

        {!descriptionHtml ? (
          <div
            onPaste={onDescriptionPaste}
            tabIndex={0}
            role="textbox"
            aria-label="Paste the problem statement"
            className={`flex-1 min-h-[220px] w-full border rounded-sm px-4 py-4 flex items-center justify-center text-center focus:outline-none focus:ring-2 focus:ring-teal-600 cursor-text ${
              errors.description ? "border-red-400" : "border-stone-300 border-dashed"
            }`}
          >
            <p className="text-sm text-stone-400">
              Click here, then paste (⌘V / Ctrl+V) —<br />formatting is kept, not just plain text
            </p>
          </div>
        ) : (
          <div className="flex-1 flex flex-col border border-stone-300 rounded-sm overflow-hidden">
            <div className="flex items-center justify-between bg-stone-50 border-b border-stone-200 px-3 py-1.5">
              <span className="font-mono text-[11px] text-stone-400 uppercase tracking-wide">
                Preview · {descriptionSource}
              </span>
              <button
                type="button"
                onClick={onClearDescription}
                className="flex items-center gap-1 text-xs text-stone-500 hover:text-stone-800"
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
          <p className="font-mono text-[11px] text-stone-400">{wordCount} words</p>
        </div>
      </div>
    </div>
  );
}
