"use client";

import { useEffect } from "react";
import Link from "next/link";
import { ROUTES } from "@/lib/routes";
import { useSessionDraft } from "@/hooks/useSessionDraft";
import { useProblem } from "@/lib/queries";
import { codeLanguage } from "@/lib/sources";
import { reanchorLinks, sameLinks } from "@/lib/codeLinks";
import Walkthrough from "@/components/walkthrough/Walkthrough";
import { WalkthroughHeader, WalkthroughNeedsText, WalkthroughSkeleton } from "@/components/walkthrough/WalkthroughFrame";

/**
 * The walkthrough of the session in progress. It reads and writes the session
 * draft, so the links are kept like everything else typed in the session and
 * are saved to the backend with the attempt when it is logged.
 */
export default function SessionWalkthroughPage() {
  const { draft, patch, hydrated } = useSessionDraft();
  const { data: problem } = useProblem(draft.selectedId, { enabled: hydrated });

  // The explanation or code may have changed since the links were made.
  useEffect(() => {
    if (!hydrated) return;
    const fitted = reanchorLinks(draft.codeLinks, draft.optimized, draft.code);
    if (!sameLinks(fitted, draft.codeLinks)) patch({ codeLinks: fitted });
    // Once, after the draft loads: later changes come from this page and already fit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated]);

  if (!hydrated) return <WalkthroughSkeleton />;

  const missing = !draft.optimized.trim() ? "optimized explanation" : !draft.code.trim() ? "code" : null;
  const links = reanchorLinks(draft.codeLinks, draft.optimized, draft.code);

  return (
    <div className="space-y-4">
      <WalkthroughHeader
        backHref={ROUTES.session}
        backLabel="Back to session"
        title={problem?.title ?? "Current session"}
        note="Links are kept with this session and saved when you log the attempt. The timer doesn't run on this page."
        actions={
          <Link href={ROUTES.session} className="rounded-md bg-accent px-3 py-1.5 text-[13px] font-semibold text-white hover:bg-accent-dark">
            Done
          </Link>
        }
      />
      {missing ? (
        <WalkthroughNeedsText missing={missing}>
          <Link href={ROUTES.session} className="mt-2 rounded-md bg-accent px-3 py-1.5 text-[13px] font-semibold text-white hover:bg-accent-dark">
            Back to session
          </Link>
        </WalkthroughNeedsText>
      ) : (
        <Walkthrough
          notes={draft.optimized}
          code={draft.code}
          language={codeLanguage(problem)}
          links={links}
          onChange={(codeLinks) => patch({ codeLinks })}
          initialMode={links.length ? "review" : "link"}
        />
      )}
    </div>
  );
}
