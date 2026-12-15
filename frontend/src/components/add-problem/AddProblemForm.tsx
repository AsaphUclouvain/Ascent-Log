"use client";
import { ADD_PROBLEM_DRAFT_KEY } from "@/lib/localData";
import Link from "next/link";

import { useEffect, useMemo, useRef, useState } from "react";
import { TriangleAlert } from "lucide-react";
import type { ClipboardEvent, FormEvent } from "react";
import { api, type AddProblemResult, type ProblemConflict, type SourceSlug } from "@/lib/api";
import { SOURCES, SOURCE_NAMES, canonicalProblemUrl, problemSlugFromUrl, sourceFromUrl, type ParseResult } from "@/lib/sources";
import {
  getDescriptionSourceFromUrl,
  normalizeProblemDescriptionHtml,
  styleLeetCodeDescriptionHtml,
} from "@/lib/styleLeetCodeDescriptionHtml";
import AddProblemFields from "./AddProblemFields";
import AddProblemSuccess from "./AddProblemSuccess";
import PasteSourceDialog from "./PasteSourceDialog";
import { ButtonBusy } from "@/components/ui/Spinner";
import { DIFFICULTIES } from "@/lib/difficulty";
import { ROUTES, problemsPath } from "@/lib/routes";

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
    const raw = window.localStorage.getItem(ADD_PROBLEM_DRAFT_KEY);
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
    window.localStorage.setItem(ADD_PROBLEM_DRAFT_KEY, JSON.stringify({ version: 2, draft }));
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

function defaultOnSubmit(payload: AddProblemPayload): Promise<AddProblemResult> {
  return api.addProblem(payload);
}

export type FetchState = "idle" | "loading" | "done" | "locked" | "failed";

/** Wait this long after the URL stops changing before fetching it by itself. */
const AUTO_FETCH_DELAY_MS = 400;

/** What the user pasted in the dialog when it holds no problem the parser can read:
 * a whole page (a bot check, a sign-in wall) is refused, anything else is taken as the
 * statement itself, and the user fills the title and difficulty. */
function looksLikeWholePage(text: string) {
  return /<!doctype html|<html[\s>]/i.test(text);
}

export default function AddProblemForm({
  onSubmit = defaultOnSubmit,
  defaultSource = "leetcode",
  fetchSourcePage = api.fetchSourcePage,
  renderPreviewHtml = styleLeetCodeDescriptionHtml,
}: {
  onSubmit?: (payload: AddProblemPayload) => Promise<AddProblemResult>;
  defaultSource?: SourceSlug;
  fetchSourcePage?: (source: SourceSlug, slug: string) => Promise<{ body: string }>;
  renderPreviewHtml?: (rawHtml: string) => string;
}) {
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [source, setSource] = useState<SourceSlug>(defaultSource);
  const [descriptionHtml, setDescriptionHtml] = useState("");
  const [category, setCategory] = useState("");
  const [fetchState, setFetchState] = useState<FetchState>("idle");
  /** Open when the automatic fetch failed or the problem is locked: the last resort. */
  const [pasteOpen, setPasteOpen] = useState(false);
  /** "source:slug" of the last fetch started, so one URL is fetched once by itself and a
   * late answer for an older URL is dropped. */
  const fetchKeyRef = useRef("");
  /** "source:slug" of the problem whose fetch or paste filled the form, so a failed fetch for
   * another problem does not leave that problem's fields behind. */
  const filledFromRef = useRef("");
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
  /** What the API said the entry duplicates, while status is "conflict". */
  const [conflict, setConflict] = useState<ProblemConflict | null>(null);

  useEffect(() => {
    const saved = readAddProblemDraft();
    if (saved) {
      setUrl(typeof saved.url === "string" ? canonicalProblemUrl(saved.url) ?? saved.url : "");
      setTitle(typeof saved.title === "string" ? saved.title : "");
      setDifficulty(typeof saved.difficulty === "string" ? saved.difficulty : "");
      setTagsInput(typeof saved.tagsInput === "string" ? saved.tagsInput : "");
      const savedSource = saved.source === "datalemur" || saved.source === "leetcode" ? saved.source : defaultSource;
      setSource(savedSource);
      // A restored draft was already filled: do not fetch it again by itself.
      if (typeof saved.url === "string") fetchKeyRef.current = `${savedSource}:${problemSlugFromUrl(savedSource, saved.url)}`;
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

  const slug = useMemo(() => problemSlugFromUrl(source, url), [source, url]);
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
    // A whole problem page pasted (View Source, copy all) fills the form like a fetch.
    const parsed = captured ? sourceInfo.parse(captured, slug || undefined) : null;
    if (parsed?.ok) {
      applyResult(parsed);
      return;
    }
    setDescriptionHtml(captured);
    setTouched((current) => ({ ...current, description: true }));
  }

  /** Fill the form from what a parser read; open the paste dialog when it read no
   * statement. */
  function applyResult(result: ParseResult) {
    if (result.ok) {
      const p = result.problem;
      filledFromRef.current = `${source}:${slug}`;
      if (p.title) setTitle(p.title);
      if (p.difficulty) setDifficulty(p.difficulty);
      if (p.tags.length) setTagsInput(p.tags.join(", "));
      setCategory(p.category ?? "");
      setDescriptionHtml(p.descriptionHtml);
      setTouched((current) => ({ ...current, title: true, difficulty: true, description: true }));
      setFetchState("done");
      setPasteOpen(false);
    } else if (result.reason === "locked") {
      const p = result.partial;
      setTitle(p.title);
      if (p.difficulty) setDifficulty(p.difficulty);
      if (p.tags.length) setTagsInput(p.tags.join(", "));
      setFetchState("locked");
      setPasteOpen(true);
    } else {
      setFetchState("failed");
      setPasteOpen(true);
    }
  }

  async function fetchFromSource() {
    if (!slug || urlSource !== source) {
      setTouched((current) => ({ ...current, url: true }));
      return;
    }
    const key = `${source}:${slug}`;
    fetchKeyRef.current = key;
    setFetchState("loading");
    let result: ParseResult;
    try {
      const page = await fetchSourcePage(source, slug);
      result = sourceInfo.parse(page.body, slug);
    } catch {
      result = { ok: false, reason: "unreadable" };
    }
    if (fetchKeyRef.current !== key) return;
    if (!result.ok && filledFromRef.current && filledFromRef.current !== key) {
      filledFromRef.current = "";
      setDifficulty("");
      setTitle("");
      setTagsInput("");
      setCategory("");
      setDescriptionHtml("");
    }
    applyResult(result);
  }

  // Fetch by itself as soon as the URL names a problem: the user pastes the URL and the
  // form fills. The Fetch button runs the same fetch again by hand.
  useEffect(() => {
    if (!draftHydrated || !slug || urlSource !== source || fetchKeyRef.current === `${source}:${slug}`) return;
    const timer = setTimeout(fetchFromSource, AUTO_FETCH_DELAY_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs for a new problem URL only
  }, [draftHydrated, source, slug, urlSource]);

  /** What the user pasted in the dialog. Returns an error to show there, or "" when the
   * form took it. */
  function handleDialogPaste(captured: string): string {
    const result = sourceInfo.parse(captured, slug || undefined);
    if (result.ok) {
      applyResult(result);
      return "";
    }
    if (result.reason === "locked") {
      return `The statement is still locked in that page. Log in to ${sourceInfo.name} with an account that can open it, then copy again.`;
    }
    if (looksLikeWholePage(captured)) {
      return "That page holds no problem. It may be a sign-in or robot check: open the problem in your browser, then copy again.";
    }
    if (getPlainText(captured).trim().length < 20) return "That is too short to be the statement.";
    setDescriptionHtml(captured);
    setTouched((current) => ({ ...current, description: true }));
    setPasteOpen(false);
    return "";
  }

  function handleUrlChange(next: string) {
    setUrl(next);
    // A URL from another source switches the source, so a pasted DataLemur link just works.
    const nextSource = next.trim() ? sourceFromUrl(next) : null;
    if (nextSource && nextSource !== source) chooseSource(nextSource);
  }

  /** A pasted problem link replaces the field with its root link, so the field shows
   * what gets checked and stored. Anything else pastes as usual. */
  function handleUrlPaste(text: string): boolean {
    const root = canonicalProblemUrl(text);
    if (!root) return false;
    handleUrlChange(root);
    return true;
  }

  function handleFieldBlur(field: "url" | "title" | "difficulty") {
    if (field === "url") {
      const root = canonicalProblemUrl(url);
      if (root && root !== url) setUrl(root);
    }
    setTouched((current) => ({ ...current, [field]: true }));
  }

  function chooseSource(next: SourceSlug) {
    setSource(next);
    setFetchState("idle");
    setPasteOpen(false);
    if (next !== "datalemur") setCategory("");
  }

  function buildPayload(force = false): AddProblemPayload {
    return {
      source,
      url: canonicalProblemUrl(url) ?? url.trim(),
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
          window.localStorage.removeItem(ADD_PROBLEM_DRAFT_KEY);
        } catch {}
        setStatus("success");
      } else if (result.conflict) {
        setConflict(result.conflict);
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
    setPasteOpen(false);
    fetchKeyRef.current = "";
    filledFromRef.current = "";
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
        <Link href={ROUTES.problems} className="text-[13px] text-ink-muted hover:text-ink">Problems</Link>
        <span className="text-ink-muted">/</span>
        <h1 className="text-[22px] font-bold">Add a problem</h1>
        {slug && <span className="ml-auto mono text-[12px] text-ink-muted">{slug}</span>}
      </div>

      <form onSubmit={handleSubmit} className="rounded-lg border border-line bg-surface px-5 py-5 space-y-5">
        {status === "conflict" && conflict && (
          <div className="border border-amber-300 bg-amber-50 rounded-md p-4 flex items-start gap-3">
            <TriangleAlert className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm text-ink">{conflictMessage(conflict)}</p>
              <ul className="mt-2 space-y-1">
                {conflict.matches.map((m) => (
                  <li key={m.id} className="text-[13px] text-ink-muted break-words">
                    <Link href={problemsPath(m.id)} className="font-medium text-ink hover:text-accent">
                      {m.title}
                    </Link>
                    {m.source && SOURCE_NAMES[m.source] ? ` on ${SOURCE_NAMES[m.source]}` : ""}
                    {" · "}
                    {matchedFields(m.fields)}
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex gap-3">
                {conflict.canOverwrite && (
                  <button
                    type="button"
                    onClick={() => handleSubmit(undefined, true)}
                    className="text-sm font-medium px-3 py-1.5 bg-accent text-white rounded-md hover:bg-accent-dark"
                  >
                    Overwrite
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setStatus("idle")}
                  className="text-sm font-medium px-3 py-1.5 text-ink-muted hover:text-ink"
                >
                  {conflict.canOverwrite ? "Cancel" : "Close"}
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
          fetchState={fetchState}
          onFetch={fetchFromSource}
          onOpenPaste={() => setPasteOpen(true)}
          descriptionHtml={descriptionHtml}
          descriptionSource={descriptionSource}
          previewHtml={previewHtml}
          wordCount={wordCount}
          errors={visibleErrors}
          difficulties={[...DIFFICULTIES]}
          onUrlChange={handleUrlChange}
          onTitleChange={setTitle}
          onDifficultyChange={setDifficulty}
          onTagsChange={setTagsInput}
          onSourceChange={chooseSource}
          onFieldBlur={handleFieldBlur}
          onUrlPaste={handleUrlPaste}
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

      {pasteOpen && (fetchState === "failed" || fetchState === "locked") && (
        <PasteSourceDialog
          sourceName={sourceInfo.name}
          problemUrl={url.trim()}
          locked={fetchState === "locked"}
          onPaste={handleDialogPaste}
          onClose={() => setPasteOpen(false)}
        />
      )}
    </div>
  );
}

function conflictMessage(conflict: ProblemConflict): string {
  if (conflict.canOverwrite) return "This problem is already in Ascent Log for everyone. Overwrite its data with this entry?";
  if (conflict.matches.length > 1) {
    return "This entry matches more than one problem already in Ascent Log, so it can't replace one of them. Check the link and the title.";
  }
  return "This problem is already in Ascent Log for everyone. Only an admin can change a shared problem.";
}

function matchedFields(fields: ("link" | "title")[]): string {
  if (fields.includes("link") && fields.includes("title")) return "same link and title";
  return fields.includes("link") ? "same link" : "same title";
}
