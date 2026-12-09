"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { TriangleAlert } from "lucide-react";
import type { ClipboardEvent, FormEvent } from "react";
import { api } from "@/lib/api";
import {
  getDescriptionSourceFromUrl,
  normalizeProblemDescriptionHtml,
  styleLeetCodeDescriptionHtml,
} from "@/lib/styleLeetCodeDescriptionHtml";
import ManualEntryFields from "./ManualEntryFields";
import ManualEntrySuccess from "./ManualEntrySuccess";

const DIFFICULTIES = ["Easy", "Medium", "Hard"];
const DRAFT_KEY = "ascent.manual-entry.draft.v1";

type ManualEntryDraft = {
  url: string;
  title: string;
  difficulty: string;
  tagsInput: string;
  listSlug: string;
  descriptionHtml: string;
};

const LISTS = [
  { slug: "leetcode-practice", label: "LeetCode Practice" },
  { slug: "sql-practice", label: "SQL Practice" }
];

function normalizeListSlug(slug: string | undefined, fallback: string) {
  if (slug === "leetcode-daily-practice") return "leetcode-practice";
  return slug ?? fallback;
}

function readManualEntryDraft(): Partial<ManualEntryDraft> | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.version !== 1 || typeof parsed.draft !== "object") return null;
    return parsed.draft;
  } catch {
    return null;
  }
}

function writeManualEntryDraft(draft: ManualEntryDraft) {
  try {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ version: 1, draft }));
  } catch {}
}

function slugFromUrl(url: string) {
  try {
    const clean = url.trim().replace(/\/+$/, "");
    const parts = clean.split("/");
    return parts[parts.length - 1] || "";
  } catch {
    return "";
  }
}

function getPlainText(html: string) {
  if (!html) return "";
  try {
    return new DOMParser().parseFromString(html, "text/html").body.textContent || "";
  } catch {
    return "";
  }
}

function defaultOnSubmit(payload: {
  leetcode_url: string;
  title: string;
  difficulty: string;
  topics: string[];
  description_html: string;
  list_slug?: string;
  force?: boolean;
}): Promise<{ ok: boolean; conflict?: boolean }> {
  return api.manualEntry({
    ...payload,
    list_slug: payload.list_slug ?? "leetcode-practice",
  });
}

export default function ManualEntryForm({
  onSubmit = defaultOnSubmit,
  defaultListSlug = "leetcode-practice",
  renderPreviewHtml = styleLeetCodeDescriptionHtml,
}: {
  onSubmit?: (payload: {
    leetcode_url: string;
    title: string;
    difficulty: string;
    topics: string[];
    description_html: string;
    list_slug?: string;
    force?: boolean;
  }) => Promise<{ ok: boolean; conflict?: boolean }>;
  defaultListSlug?: string;
  renderPreviewHtml?: (rawHtml: string) => string;
}) {
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [listSlug, setListSlug] = useState(defaultListSlug);
  const [descriptionHtml, setDescriptionHtml] = useState("");
  const [draftHydrated, setDraftHydrated] = useState(false);
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draft = useMemo<ManualEntryDraft>(
    () => ({ url, title, difficulty, tagsInput, listSlug, descriptionHtml }),
    [url, title, difficulty, tagsInput, listSlug, descriptionHtml]
  );
  const draftRef = useRef(draft);
  draftRef.current = draft;

  const [touched, setTouched] = useState<{ [key: string]: boolean }>({});
  const [status, setStatus] = useState<"idle" | "submitting" | "conflict" | "success" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    const saved = readManualEntryDraft();
    if (saved) {
      setUrl(typeof saved.url === "string" ? saved.url : "");
      setTitle(typeof saved.title === "string" ? saved.title : "");
      setDifficulty(typeof saved.difficulty === "string" ? saved.difficulty : "");
      setTagsInput(typeof saved.tagsInput === "string" ? saved.tagsInput : "");
      setListSlug(
        normalizeListSlug(
          typeof saved.listSlug === "string" ? saved.listSlug : undefined,
          defaultListSlug
        )
      );
      setDescriptionHtml(
        typeof saved.descriptionHtml === "string"
          ? saved.descriptionHtml
          : ""
      );
    }
    setDraftHydrated(true);
  }, [defaultListSlug]);

  useEffect(() => {
    if (!draftHydrated) return;
    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    saveTimeoutRef.current = setTimeout(() => writeManualEntryDraft(draft), 400);
    return () => {
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    };
  }, [draft, draftHydrated]);

  useEffect(() => {
    if (!draftHydrated) return;
    const flushDraft = () => writeManualEntryDraft(draftRef.current);
    window.addEventListener("beforeunload", flushDraft);
    return () => window.removeEventListener("beforeunload", flushDraft);
  }, [draftHydrated]);

  const slug = useMemo(() => slugFromUrl(url), [url]);
  const descriptionSource = useMemo(() => getDescriptionSourceFromUrl(url), [url]);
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
    url: url.trim() ? "" : "Paste the LeetCode problem URL.",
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
    setDescriptionHtml(captured);
    setTouched((current) => ({ ...current, description: true }));
  }

  function buildPayload(force = false) {
    return {
      leetcode_url: url.trim(),
      title: title.trim(),
      difficulty,
      topics: tagsInput
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
      description_html: normalizedDescriptionHtml,
      list_slug: listSlug,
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
    setTouched({});
    setStatus("idle");
  }

  if (status === "success") {
    return (
      <ManualEntrySuccess
        slug={slug}
        listLabel={LISTS.find((list) => list.slug === listSlug)?.label}
        onAddAnother={addAnother}
      />
    );
  }

  return (
    <div className="max-w-3xl mx-auto p-6 md:p-8">
      <div className="border border-stone-300 border-b-0 rounded-t-sm bg-stone-100 px-6 py-4 flex items-baseline justify-between">
        <div>
          <p className="font-mono text-[11px] tracking-[0.2em] text-stone-500 uppercase">Manual Entry</p>
          <h2 className="font-serif text-2xl text-stone-900 mt-0.5">Add a problem by hand</h2>
        </div>
        <p className="font-mono text-xs text-stone-400 hidden sm:block">
          {slug ? `#${slug}` : "#—"}
        </p>
      </div>
      <p className="font-mono text-[11px] text-stone-400 border-x border-stone-300 bg-stone-50 px-6 py-2 border-b border-dashed border-stone-300">
        for problems the automated fetch couldn&apos;t find
      </p>

      <form onSubmit={handleSubmit} className="border border-t-0 border-stone-300 rounded-b-sm bg-white px-6 py-6 space-y-6">
        {status === "conflict" && (
          <div className="border border-amber-300 bg-amber-50 rounded-sm p-4 flex items-start gap-3">
            <TriangleAlert className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
            <div className="flex-1">
              <p className="text-sm text-stone-800">
                This problem already has auto-fetched data. Overwrite it with your manual entry?
              </p>
              <div className="mt-3 flex gap-3">
                <button
                  type="button"
                  onClick={() => handleSubmit(undefined, true)}
                  className="text-sm font-medium px-3 py-1.5 bg-stone-900 text-stone-50 rounded-sm hover:bg-stone-800"
                >
                  Overwrite
                </button>
                <button
                  type="button"
                  onClick={() => setStatus("idle")}
                  className="text-sm font-medium px-3 py-1.5 text-stone-600 hover:text-stone-900"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}

        {status === "error" && (
          <div className="border border-red-300 bg-red-50 rounded-sm p-3 text-sm text-red-800">
            {errorMsg}
          </div>
        )}

        <ManualEntryFields
          url={url}
          title={title}
          difficulty={difficulty}
          tagsInput={tagsInput}
          listSlug={listSlug}
          descriptionHtml={descriptionHtml}
          descriptionSource={descriptionSource}
          previewHtml={previewHtml}
          wordCount={wordCount}
          errors={visibleErrors}
          difficulties={DIFFICULTIES}
          lists={LISTS}
          onUrlChange={setUrl}
          onTitleChange={setTitle}
          onDifficultyChange={setDifficulty}
          onTagsChange={setTagsInput}
          onListChange={setListSlug}
          onFieldBlur={(field) => setTouched((current) => ({ ...current, [field]: true }))}
          onDescriptionPaste={handlePaste}
          onClearDescription={() => {
            setDescriptionHtml("");
            setTouched((current) => ({ ...current, description: true }));
          }}
        />

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-stone-200">
          <button
            type="submit"
            disabled={status === "submitting"}
            className="px-5 py-2 text-sm font-medium bg-stone-900 text-stone-50 rounded-sm hover:bg-stone-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {status === "submitting" ? "Logging…" : "Log entry"}
          </button>
        </div>
      </form>
    </div>
  );
}
