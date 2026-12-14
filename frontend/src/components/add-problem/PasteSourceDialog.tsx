"use client";
import { useEffect, useRef, useState } from "react";
import type { ClipboardEvent } from "react";
import { ClipboardPaste, Lock, TriangleAlert, X } from "lucide-react";

/**
 * The last resort when the automatic fetch could not read a problem: the user pastes the
 * page (or only the statement) here. For a locked problem (LeetCode Premium) it says so
 * and asks the user to log in on the site first.
 */
export default function PasteSourceDialog({
  sourceName,
  problemUrl,
  locked,
  onPaste,
  onClose,
}: {
  sourceName: string;
  problemUrl: string;
  locked: boolean;
  /** Returns an error to show, or "" when the form took the text (the dialog then closes). */
  onPaste: (text: string) => string;
  onClose: () => void;
}) {
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const areaRef = useRef<HTMLTextAreaElement>(null);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    areaRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCloseRef.current();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function submit(text: string) {
    if (!text.trim()) {
      setError("Paste the page or the statement first.");
      return;
    }
    setError(onPaste(text));
  }

  // Keep the formatting of a copied statement: take the HTML from the clipboard.
  function handlePaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const html = event.clipboardData?.getData("text/html");
    const text = event.clipboardData?.getData("text/plain");
    const captured = html && html.trim() ? html : text;
    if (!captured) return;
    event.preventDefault();
    setValue(captured);
    submit(captured);
  }

  const Icon = locked ? Lock : TriangleAlert;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="paste-source-title">
      <button className="absolute inset-0 bg-black/30" onClick={onClose} aria-label="Close" tabIndex={-1} />
      <div className="relative w-full sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-xl sm:rounded-xl bg-white shadow-xl">
        <div className="flex items-start gap-3 px-5 pt-5">
          <span className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${locked ? "bg-amber-50 text-amber-700" : "bg-red-50 text-red-700"}`}>
            <Icon className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="paste-source-title" className="text-[16px] font-bold text-ink">
              {locked ? `This ${sourceName} problem is locked` : `Couldn't read this problem from ${sourceName}`}
            </h2>
            <p className="mt-1 text-[13px] text-ink-muted">
              {locked
                ? `It is a Premium problem, so its statement can't be fetched. The title, difficulty and tags are filled in. Log in to ${sourceName} with an account that can open it, then copy the statement.`
                : `${sourceName} didn't answer, or its page has changed. As a last resort, copy the problem from its page.`}
            </p>
          </div>
          <button onClick={onClose} aria-label="Close" className="-mr-1 h-8 w-8 shrink-0 rounded-md inline-flex items-center justify-center text-ink-muted hover:bg-paper">
            <X className="h-4 w-4" />
          </button>
        </div>

        <ol className="mx-5 mt-4 list-decimal space-y-1 pl-5 text-[13px] text-ink">
          <li>
            {locked ? `Log in to ${sourceName}, then open ` : "Open "}
            {problemUrl ? (
              <a href={problemUrl} target="_blank" rel="noreferrer" className="font-medium text-accent hover:underline">the problem ↗</a>
            ) : "the problem"}
            .
          </li>
          <li>Select the statement and copy it (Ctrl/⌘+C).</li>
          <li>Paste it below. The title and difficulty stay as they are; fill them in if they are empty.</li>
        </ol>
        <p className="mx-5 mt-2 text-[12px] text-ink-muted">
          On a computer you can also paste the whole page source (Ctrl+U, then Ctrl+A and Ctrl+C) to fill every field at once.
        </p>

        <div className="px-5 pt-3">
          <label htmlFor="paste-source-area" className="sr-only">Paste the statement or the page</label>
          <textarea
            id="paste-source-area"
            ref={areaRef}
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setError("");
            }}
            onPaste={handlePaste}
            rows={5}
            placeholder="Paste here"
            className={`w-full resize-y rounded-md border px-3 py-2 font-mono text-[12px] text-ink focus:outline-none focus:ring-2 focus:ring-[#E8590C]/30 ${error ? "border-red-400" : "border-line-strong"}`}
          />
          {error && <p className="mt-1 text-xs text-red-600" role="alert">{error}</p>}
        </div>

        <div className="flex items-center justify-end gap-3 px-5 py-4">
          <button type="button" onClick={onClose} className="px-3 py-1.5 text-sm font-medium text-ink-muted hover:text-ink">
            Fill in by hand
          </button>
          <button
            type="button"
            onClick={() => submit(value)}
            className="inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-1.5 text-sm font-medium text-white hover:bg-accent-dark"
          >
            <ClipboardPaste className="h-3.5 w-3.5" /> Use it
          </button>
        </div>
      </div>
    </div>
  );
}
