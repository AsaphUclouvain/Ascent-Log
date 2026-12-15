"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { problemReviewPath } from "@/lib/routes";
import { useParams, useSearchParams } from "next/navigation";
import { useReview, useSaveCodeLinks } from "@/lib/queries";
import { codeLanguage } from "@/lib/sources";
import { type CodeLink, sameLinks } from "@/lib/codeLinks";
import ApiErrorBanner from "@/components/ui/ApiErrorBanner";
import EmptyIcon from "@/components/ui/EmptyIcon";
import { ButtonBusy } from "@/components/ui/Spinner";
import Walkthrough from "@/components/walkthrough/Walkthrough";
import { WalkthroughHeader, WalkthroughNeedsText, WalkthroughSkeleton } from "@/components/walkthrough/WalkthroughFrame";

/** The walkthrough of a logged attempt: review its links, change them, save them. */
export default function AttemptWalkthroughPage() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const problemId = Number(params.id);
  const attemptParam = searchParams.get("attempt_id");
  const attemptId = attemptParam ? Number(attemptParam) : null;

  const { data, isLoading, error, refetch } = useReview(problemId, attemptId);
  const save = useSaveCodeLinks(problemId);
  const attempt = data?.attempt ?? null;

  const saved = attempt?.code_links ?? [];
  const [links, setLinks] = useState<CodeLink[] | null>(null);
  // Start from what is saved, and again when another attempt is opened.
  useEffect(() => setLinks(null), [attempt?.id]);
  const current = links ?? saved;
  const dirty = links !== null && !sameLinks(links, saved);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const reviewHref = problemReviewPath(problemId, attempt?.id);

  if (isLoading) return <WalkthroughSkeleton />;
  if (error) return <ApiErrorBanner error={(error as Error).message} onRetry={() => refetch()} />;
  if (!data || !attempt) {
    return (
      <EmptyIcon kind="attempts" label="No attempt to walk through" className="py-14">
        <Link href={reviewHref} className="mt-2 text-[13px] text-accent hover:underline">Back to review</Link>
      </EmptyIcon>
    );
  }

  const notes = attempt.optimized_approach_notes ?? "";
  const code = attempt.code_submission ?? "";
  const missing = !notes.trim() ? "optimized explanation" : !code.trim() ? "code" : null;

  const onSave = async () => {
    if (!links) return;
    try {
      const updated = await save.mutateAsync({ attemptId: attempt.id, links });
      setLinks(updated.code_links);
    } catch {
      // shown below from save.error
    }
  };

  return (
    <div className="space-y-4">
      <WalkthroughHeader
        backHref={reviewHref}
        backLabel="Back to review"
        title={data.problem.title}
        note={
          dirty
            ? "You have changes that aren't saved yet."
            : save.isSuccess
              ? "Saved."
              : `Attempt from ${attempt.attempted_at ? new Date(attempt.attempted_at).toLocaleDateString() : "—"}.`
        }
        actions={
          missing ? undefined : (
            <>
              {dirty && (
                <button onClick={() => setLinks(null)} className="rounded-md border border-line-strong bg-surface px-3 py-1.5 text-[13px] font-medium hover:bg-paper">
                  Discard
                </button>
              )}
              <button
                onClick={onSave}
                disabled={!dirty || save.isPending}
                className="rounded-md bg-accent px-3 py-1.5 text-[13px] font-semibold text-white hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-50"
              >
                {save.isPending ? <ButtonBusy text="Saving" /> : "Save links"}
              </button>
            </>
          )
        }
      />
      {save.error && <ApiErrorBanner error={save.error.message} />}
      {missing ? (
        <WalkthroughNeedsText missing={missing} />
      ) : (
        <Walkthrough
          key={attempt.id}
          notes={notes}
          code={code}
          language={codeLanguage(data.problem)}
          links={current}
          onChange={setLinks}
          initialMode={saved.length ? "review" : "link"}
        />
      )}
    </div>
  );
}
