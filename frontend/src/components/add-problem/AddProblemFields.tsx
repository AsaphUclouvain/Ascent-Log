import {
  ChevronDown,
  ClipboardPaste,
  DownloadCloud,
  Link2,
  Tag,
  TriangleAlert,
  X,
} from "lucide-react";
import type { ClipboardEvent } from "react";
import type { SourceSlug } from "@/lib/api";
import type { SourceInfo } from "@/lib/sources";
import type { DescriptionSource } from "@/lib/styleLeetCodeDescriptionHtml";
import Spinner from "@/components/ui/Spinner";
import type { FetchState } from "./AddProblemForm";

type AddProblemField = "url" | "title" | "difficulty";

interface AddProblemFieldsProps {
  url: string;
  title: string;
  difficulty: string;
  tagsInput: string;
  source: SourceSlug;
  sources: SourceInfo[];
  fetchState: FetchState;
  onFetch: () => void;
  onOpenPaste: () => void;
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
  onUrlChange: (value: string) => void;
  onTitleChange: (value: string) => void;
  onDifficultyChange: (value: string) => void;
  onTagsChange: (value: string) => void;
  onSourceChange: (value: SourceSlug) => void;
  onFieldBlur: (field: AddProblemField) => void;
  /** A paste into the URL field. True when it took the text (a problem link, cut to its
   * root), so the browser does not paste it too. */
  onUrlPaste: (text: string) => boolean;
  onDescriptionPaste: (event: ClipboardEvent<HTMLDivElement>) => void;
  onClearDescription: () => void;
}

export default function AddProblemFields({
  url,
  title,
  difficulty,
  tagsInput,
  source,
  sources,
  fetchState,
  onFetch,
  onOpenPaste,
  descriptionHtml,
  descriptionSource,
  previewHtml,
  wordCount,
  errors,
  difficulties,
  onUrlChange,
  onTitleChange,
  onDifficultyChange,
  onTagsChange,
  onSourceChange,
  onFieldBlur,
  onUrlPaste,
  onDescriptionPaste,
  onClearDescription,
}: AddProblemFieldsProps) {
  const sourceInfo = sources.find((s) => s.slug === source) ?? sources[0];
  const sourceName = sourceInfo.name;
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      <div className="space-y-5">
        <div>
          <span id="source-label" className="block text-[13px] font-medium text-ink mb-1.5">
            Source
          </span>
          <div role="radiogroup" aria-labelledby="source-label" className="inline-flex rounded-md border border-line-strong p-0.5">
            {sources.map((s) => (
              <button
                key={s.slug}
                type="button"
                role="radio"
                aria-checked={source === s.slug}
                onClick={() => onSourceChange(s.slug)}
                className={`rounded px-3 py-1 text-[13px] font-medium transition ${
                  source === s.slug ? "bg-ink text-white" : "text-ink-muted hover:text-ink"
                }`}
              >
                {s.name}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="problem-url" className="flex items-center gap-1.5 text-[13px] font-medium text-ink mb-1.5">
            <Link2 className="w-3.5 h-3.5" /> {sourceName} URL
          </label>
          <div className="flex gap-2">
            <input
              id="problem-url"
              type="text"
              value={url}
              onChange={(e) => onUrlChange(e.target.value)}
              onBlur={() => onFieldBlur("url")}
              onPaste={(e) => {
                if (onUrlPaste(e.clipboardData.getData("text/plain"))) e.preventDefault();
              }}
              placeholder={sourceInfo.example}
              className={`min-w-0 flex-1 border rounded-md px-3 py-2 text-sm font-mono text-ink focus:outline-none focus:ring-2 focus:ring-[#E8590C]/30 ${
                errors.url ? "border-red-400" : "border-line-strong"
              }`}
            />
            <button
              type="button"
              onClick={onFetch}
              disabled={fetchState === "loading"}
              title="Read the problem from its page"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-line-strong px-3 py-2 text-[13px] font-medium text-ink hover:border-[#E8590C] hover:text-[#E8590C] disabled:opacity-60"
            >
              {fetchState === "loading" ? <Spinner size={14} label="Fetching" /> : <DownloadCloud className="h-3.5 w-3.5" />}
              Fetch
            </button>
          </div>
          {errors.url && <p className="text-xs text-red-600 mt-1">{errors.url}</p>}
          {!errors.url && fetchState === "loading" && (
            <p className="text-xs text-ink-muted mt-1">Reading the problem from {sourceName}…</p>
          )}
          {!errors.url && fetchState === "done" && (
            <p className="text-xs text-ink-muted mt-1">Filled from {sourceName}. Check it, then add the problem.</p>
          )}
          {!errors.url && (fetchState === "failed" || fetchState === "locked") && (
            <p className="text-xs text-red-600 mt-1">
              {fetchState === "locked" ? "The statement is locked (Premium). " : `Could not read the problem from ${sourceName}. `}
              <button type="button" onClick={onOpenPaste} className="font-medium underline underline-offset-2 hover:text-red-800">
                Paste it instead
              </button>
            </p>
          )}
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
