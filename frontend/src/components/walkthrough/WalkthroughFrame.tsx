"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import EmptyIcon from "@/components/ui/EmptyIcon";
import { Bone, BoneText, Loading, boneWidth } from "@/components/ui/Skeleton";

/** The walkthrough pages' header: a way back, the problem, a note and the page's actions. */
export function WalkthroughHeader({
  backHref,
  backLabel,
  title,
  note,
  actions,
}: {
  backHref: string;
  backLabel: string;
  title: string;
  note: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
      <div className="min-w-0 flex-1">
        <Link href={backHref} className="inline-flex items-center gap-1 text-[13px] text-ink-muted hover:text-accent">
          <ArrowLeft size={14} aria-hidden /> {backLabel}
        </Link>
        <h1 className="mt-1 truncate text-[22px] font-bold leading-tight">
          Walkthrough <span className="font-normal text-ink-muted">· {title}</span>
        </h1>
        <p className="mt-0.5 text-[13px] text-ink-muted">{note}</p>
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

/** Shown instead of the panes when the explanation or the code is still empty. */
export function WalkthroughNeedsText({ missing, children }: { missing: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-line bg-surface">
      <EmptyIcon kind="notes" label={`Write the ${missing} first`} className="py-14">
        <p className="max-w-sm text-center text-[13px] text-ink-muted">
          A walkthrough links parts of the optimized explanation to lines of the code, so it needs both.
        </p>
        {children}
      </EmptyIcon>
    </div>
  );
}

/** The loading shape of a walkthrough page: the real header, mode switch and panes, with bones only for data. */
export function WalkthroughSkeleton() {
  const pane = (title: string, lines: number, dark = false) => (
    <div className="overflow-hidden rounded-lg border border-line bg-surface">
      <div className="flex h-10 items-center border-b border-line bg-surface-2 px-4 text-[13px] font-semibold">{title}</div>
      <div className={`walkthrough__pane space-y-2 p-4 ${dark ? "walkthrough__code" : ""}`}>
        {Array.from({ length: lines }, (_, i) => (
          <BoneText key={i} className="text-[14px] leading-7" w={boneWidth(i)} />
        ))}
      </div>
    </div>
  );
  return (
    <Loading label="Loading the walkthrough" className="space-y-4">
      <div>
        <BoneText className="text-[13px]" w="90px" />
        <h1 className="mt-1 text-[22px] font-bold leading-tight">
          Walkthrough <span className="inline-block w-48 align-middle"><BoneText className="text-[22px]" /></span>
        </h1>
        <BoneText className="mt-0.5 text-[13px]" w="min(320px, 60%)" />
      </div>
      <Bone className="h-8 w-[118px] rounded-md" />
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {pane("Optimized explanation", 6)}
        {pane("Code", 8, true)}
      </div>
    </Loading>
  );
}
