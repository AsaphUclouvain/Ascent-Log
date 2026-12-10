"use client";
import Link from "next/link";

import { useEffect, useMemo, useRef, useState } from "react";
import { TriangleAlert } from "lucide-react";
import type { ClipboardEvent, FormEvent } from "react";
import { api, type SourceSlug } from "@/lib/api";
import { SOURCES, sourceFromUrl } from "@/lib/sources";
import { dataLemurSlugFromUrl, looksLikeDataLemurPage, parseDataLemurPage } from "@/lib/sources/datalemur";
import {
  getDescriptionSourceFromUrl,
  normalizeProblemDescriptionHtml,
  styleLeetCodeDescriptionHtml,
} from "@/lib/styleLeetCodeDescriptionHtml";
import AddProblemFields from "./AddProblemFields";
import AddProblemSuccess from "./AddProblemSuccess";
import { ButtonBusy } from "@/components/ui/Spinner";
import { DIFFICULTIES } from "@/lib/difficulty";

const DRAFT_KEY = "ascent.add-problem.draft.v2";
const OLD_DRAFT_KEY = "ascent.manual-entry.draft.v1";

type AddProblemDraft = {
  url: string;
  title: string;
  difficulty: string;
  tagsInput: string;
  source: SourceSlug;
  descriptionHtml: string;
  category: string;
};

type AddProblemPayload = {
  source: SourceSlug;
  url: string;
  title: string;
  difficulty: string;
  topics: string[];
  description_html: string;
  category?: string | null;
  force?: boolean;
};

function readAddProblemDraft(): Partial<AddProblemDraft> | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.version !== 2 || typeof parsed.draft !== "object") return null;
    return parsed.draft;
  } catch {
    return null;
  }
}

function writeAddProblemDraft(draft: AddProblemDraft) {
  try {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ version: 2, draft }));
  } catch {}
}

function getPlainText(html: string) {
  if (!html) return "";
  try {
    return new DOMParser().parseFromString(html, "text/html").body.textContent || "";
  } catch {
    return "";
  }
}

function defaultOnSubmit(payload: AddProblemPayload): Promise<{ ok: boolean; conflict?: boolean }> {
  return api.addProblem(payload);
}

/** The problem's slug in its URL: "two-sum" for ".../problems/two-sum/description/". */
function slugFromUrl(source: SourceSlug, url: string) {
  if (source === "datalemur") return dataLemurSlugFromUrl(url);
  try {
    const parts = new URL(url.includes("://") ? url.trim() : `https://${url.trim()}`).pathname.split("/").filter(Boolean);
    const at = parts.indexOf("problems");
    return at >= 0 && parts[at + 1] ? parts[at + 1] : parts[parts.length - 1] || "";
  } catch {
    return "";
  }
}

export default function AddProblemForm({
  onSubmit = defaultOnSubmit,
  defaultSource = "leetcode",
  fetchSourcePage = api.fetchSourcePage,
  renderPreviewHtml = styleLeetCodeDescriptionHtml,
}: {
  onSubmit?: (payload: AddProblemPayload) => Promise<{ ok: boolean; conflict?: boolean }>;
  defaultSource?: SourceSlug;
  fetchSourcePage?: (source: SourceSlug, slug: string) => Promise<{ html: string }>;
  renderPreviewHtml?: (rawHtml: string) => string;
}) {
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [source, setSource] = useState<SourceSlug>(defaultSource);
  const [descriptionHtml, setDescriptionHtml] = useState("");
  const [category, setCategory] = useState("");
  const [fetchState, setFetchState] = useState<"idle" | "loading" | "done" | "failed">("idle");
  const [draftHydrated, setDraftHydrated] = useState(false);
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draft = useMemo<AddProblemDraft>(
    () => ({ url, title, difficulty, tagsInput, source, descriptionHtml, category }),
    [url, title, difficulty, tagsInput, source, descriptionHtml, category]
  );
  const draftRef = useRef(draft);
  draftRef.current = draft;

  const [touched, setTouched] = useState<{ [key: string]: boolean }>({});
  const [status, setStatus] = useState<"idle" | "submitting" | "conflict" | "success" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    const saved = readAddProblemDraft();
    if (saved) {
      setUrl(typeof saved.url === "string" ? saved.url : "");
      setTitle(typeof saved.title === "string" ? saved.title : "");
      setDifficulty(typeof saved.difficulty === "string" ? saved.difficulty : "");
      setTagsInput(typeof saved.tagsInput === "string" ? saved.tagsInput : "");
      setSource(saved.source === "datalemur" || saved.source === "leetcode" ? saved.source : defaultSource);
      setCategory(typeof saved.category === "string" ? saved.category : "");
      setDescriptionHtml(
        typeof saved.descriptionHtml === "string"
          ? saved.descriptionHtml
          : ""
      );
    }
    try {
      window.localStorage.removeItem(OLD_DRAFT_KEY);
    } catch {}
    setDraftHydrated(true);
  }, [defaultSource]);

  useEffect(() => {
    if (!draftHydrated) return;
    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    saveTimeoutRef.current = setTimeout(() => writeAddProblemDraft(draft), 400);
    return () => {
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    };
  }, [draft, draftHydrated]);

  useEffect(() => {
    if (!draftHydrated) return;
    const flushDraft = () => writeAddProblemDraft(draftRef.current);
    window.addEventListener("beforeunload", flushDraft);
    return () => window.removeEventListener("beforeunload", flushDraft);
  }, [draftHydrated]);

  const slug = useMemo(() => slugFromUrl(source, url), [source, url]);
  const urlSource = useMemo(() => (url.trim() ? sourceFromUrl(url) : null), [url]);
  const sourceInfo = SOURCES.find((s) => s.slug === source) ?? SOURCES[0];
  const descriptionSource = source === "datalemur" ? "datalemur" : getDescriptionSourceFromUrl(url);
  const normalizedDescriptionHtml = useMemo(
    () => normalizeProblemDescriptionHtml(descriptionHtml, descriptionSource),
    [descriptionHtml, descriptionSource]
  );
  const plainText = useMemo(
    () => getPlainText(normalizedDescriptionHtml),
    [normalizedDescriptionHtml]
  );
  const wordCount = useMemo(
    () => (plainText.trim() ? plainText.trim().split(/\s+/).length : 0),
    [plainText]
  );
  const previewHtml = useMemo(
    () => (normalizedDescriptionHtml ? renderPreviewHtml(normalizedDescriptionHtml) : ""),
    [normalizedDescriptionHtml, renderPreviewHtml]
  );

  const errors = {
    url: !url.trim()
      ? `Paste the ${sourceInfo.name} problem URL.`
      : urlSource !== source || !slug
        ? `That is not a ${sourceInfo.name} problem URL.`
        : "",
    title: title.trim() ? "" : "Title is required.",
    difficulty: difficulty ? "" : "Pick a difficulty.",
    description: plainText.trim().length >= 20 ? "" : "Paste the full problem statement.",
  };
  const hasErrors = Object.values(errors).some(Boolean);
  const visibleErrors = {
    url: touched.url ? errors.url : "",
    title: touched.title ? errors.title : "",
    difficulty: touched.difficulty ? errors.difficulty : "",
    description: touched.description ? errors.description : "",
  };

  function handlePaste(event: ClipboardEvent<HTMLDivElement>) {
    event.preventDefault();
    const html = event.clipboardData?.getData("text/html");
    const text = event.clipboardData?.getData("text/plain");
    const captured = html && html.trim() ? html : text;
    // A whole DataLemur page pasted (View Source, copy all) is parsed like a fetched one.
    if (captured && looksLikeDataLemurPage(captured)) {
      if (applyDataLemurPage(captured)) return;
    }
    setDescriptionHtml(captured);
    setTouched((current) => ({ ...current, description: true }));
  }

  /** Fill the form from a DataLemur page. Returns false when the page held no question. */
  function applyDataLemurPage(html: string): boolean {
    const question = parseDataLemurPage(html, slug || undefined);
    if (!question) return false;
    setTitle(question.title);
    if (question.difficulty) setDifficulty(question.difficulty);
    setTagsInput(question.tags.join(", "));
    setCategory(question.category ?? "");
    setDescriptionHtml(question.descriptionHtml);
    setTouched((current) => ({ ...current, title: true, difficulty: true, description: true }));
    return true;
  }

  async function fetchFromSource() {
    if (!sourceInfo.canFetch || !slug || urlSource !== source) {
      setTouched((current) => ({ ...current, url: true }));
      return;
    }
    setFetchState("loading");
    try {
      const page = await fetchSourcePage(source, slug);
      setFetchState(applyDataLemurPage(page.html) ? "done" : "failed");
    } catch {
      setFetchState("failed");
    }
  }

  function chooseSource(next: SourceSlug) {
    setSource(next);
    setFetchState("idle");
    if (next !== "datalemur") setCategory("");
  }

  function buildPayload(force = false): AddProblemPayload {
    return {
      source,
      url: url.trim(),
      title: title.trim(),
      difficulty,
      topics: tagsInput
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
      description_html: normalizedDescriptionHtml,
      category: category || null,
      ...(force ? { force: true } : {}),
    };
  }

  async function handleSubmit(event?: FormEvent, force = false) {
    event?.preventDefault();
    if (!force) {
      setTouched({ url: true, title: true, difficulty: true, description: true });
      if (hasErrors) return;
    }
    setStatus("submitting");
    setErrorMsg("");
    try {
      const result = await onSubmit(buildPayload(force));
      if (result.ok) {
        if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
        try {
          window.localStorage.removeItem(DRAFT_KEY);
        } catch {}
        setStatus("success");
      } else if (result.conflict) {
        setStatus("conflict");
      } else {
        setStatus("error");
        setErrorMsg("Couldn't reach the server. Try again.");
      }
    } catch {
      setStatus("error");
      setErrorMsg("Couldn't reach the server. Try again.");
    }
  }

  function addAnother() {
    setUrl("");
    setTitle("");
    setDifficulty("");
    setTagsInput("");
    setDescriptionHtml("");
    setCategory("");
    setFetchState("idle");
    setTouched({});
    setStatus("idle");
  }

  if (status === "success") {
    return (
      <AddProblemSuccess
        slug={slug}
        sourceName={sourceInfo.name}
        onAddAnother={addAnother}
      />
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <div className="flex items-center gap-3">
        <Link href="/problems" className="text-[13px] text-ink-muted hover:text-ink">Problems</Link>
        <span className="text-ink-muted">/</span>
        <h1 className="text-[22px] font-bold">Add a problem</h1>
        {slug && <span className="ml-auto mono text-[12px] text-ink-muted">{slug}</span>}
      </div>

      <form onSubmit={handleSubmit} className="rounded-lg border border-line bg-white px-5 py-5 space-y-5">
        {status === "conflict" && (
          <div className="border border-amber-300 bg-amber-50 rounded-md p-4 flex items-start gap-3">
            <TriangleAlert className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
            <div className="flex-1">
              <p className="text-sm text-ink">
                This problem is already in Ascent Log for everyone. Overwrite its data with this entry?
              </p>
              <div className="mt-3 flex gap-3">
                <button
                  type="button"
                  onClick={() => handleSubmit(undefined, true)}
                  className="text-sm font-medium px-3 py-1.5 bg-accent text-white rounded-md hover:bg-accent-dark"
                >
                  Overwrite
                </button>
                <button
                  type="button"
                  onClick={() => setStatus("idle")}
                  className="text-sm font-medium px-3 py-1.5 text-ink-muted hover:text-ink"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}

        {status === "error" && (
          <div className="border border-red-300 bg-red-50 rounded-md p-3 text-sm text-red-800">
            {errorMsg}
          </div>
        )}

        <AddProblemFields
          url={url}
          title={title}
          difficulty={difficulty}
          tagsInput={tagsInput}
          source={source}
          sources={SOURCES}
          canFetch={sourceInfo.canFetch}
          fetchState={fetchState}
          onFetch={fetchFromSource}
          descriptionHtml={descriptionHtml}
          descriptionSource={descriptionSource}
          previewHtml={previewHtml}
          wordCount={wordCount}
          errors={visibleErrors}
          difficulties={[...DIFFICULTIES]}
          onUrlChange={setUrl}
          onTitleChange={setTitle}
          onDifficultyChange={setDifficulty}
          onTagsChange={setTagsInput}
          onSourceChange={chooseSource}
          onFieldBlur={(field) => setTouched((current) => ({ ...current, [field]: true }))}
          onDescriptionPaste={handlePaste}
          onClearDescription={() => {
            setDescriptionHtml("");
            setTouched((current) => ({ ...current, description: true }));
          }}
        />

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-line">
          <button
            type="submit"
            disabled={status === "submitting"}
            className="px-5 py-2 text-sm font-medium bg-accent text-white rounded-md hover:bg-accent-dark disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {status === "submitting" ? <ButtonBusy text="Adding" /> : "Add problem"}
          </button>
        </div>
      </form>
    </div>
  );
}
