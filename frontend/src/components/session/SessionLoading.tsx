import type { ReactNode } from "react";
import { Bone, BoneText, Loading } from "@/components/ui/Skeleton";

/*
 * The session page while its code loads (route loading and the Suspense
 * fallback). It draws the session's own frame with the panes at their default
 * sizes: on desktop (1024 px and wider) the full-height two-column workspace,
 * below that the one tall column, each with the footer bar. The pane titles
 * and tab names are the real ones; only what the user fills in is a bone.
 */

const CARD = "rounded-lg border border-line bg-surface";
const HANDLE = 8; // px, the resize handle between panes

/** A pane that takes `grow` parts of its column (the panes' default sizes). */
function Pane({ grow, children }: { grow: number; children: ReactNode }) {
  return <div className="flex min-h-0 flex-col overflow-hidden" style={{ flex: `${grow} 1 0` }}>{children}</div>;
}

function Column({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`flex min-h-0 flex-col ${className}`} style={{ gap: HANDLE }}>{children}</div>;
}

function TimerBones() {
  return (
    <div className={`${CARD} flex items-center gap-2 px-3 py-1.5`}>
      <BoneText className="text-[13px] w-16" />
      <BoneText className="text-[13px] w-16" />
      <Bone className="h-[24px] w-12 rounded-md" />
    </div>
  );
}

function ProblemBones() {
  return (
    <div className={`${CARD} h-full p-4`}>
      <div className="flex items-center gap-2">
        <span className="text-[12px] text-ink-muted">Confidence</span>
        <div className="flex gap-1">{[1, 2, 3, 4, 5].map((c) => <Bone key={c} className="w-7 h-7 rounded-md" />)}</div>
      </div>
      <Bone className="mt-3 h-[30px] w-48 rounded-md" />
      <Bone className="mt-3 h-[38px] w-full rounded-md" />
      <div className="mt-2 space-y-0">
        {["62%", "48%", "70%", "55%", "66%"].map((w) => (
          <div key={w} className="flex items-center gap-3 px-1 py-2">
            <BoneText className="flex-1 text-[14px]" w={w} />
            <BoneText className="w-14 text-[12px]" w="70%" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** A tabbed editor: the real tab names over an empty writing area. */
function EditorBones({ tabs }: { tabs: string[] }) {
  return (
    <div className={`${CARD} flex h-full flex-col overflow-hidden`}>
      <div className="flex items-end gap-1 px-3 border-b border-line bg-surface-2">
        {tabs.map((t, i) => (
          <span key={t} className={`relative px-2.5 py-2 text-[13px] whitespace-nowrap ${i === 0 ? "text-ink font-semibold" : "text-ink-muted"}`}>
            {t}
            {i === 0 && <span className="absolute bottom-0 left-2 right-2 h-[2px] bg-accent" />}
          </span>
        ))}
      </div>
      <div className="flex-1 p-3"><Bone className="h-full min-h-[40px] w-full rounded-[10px] opacity-60" /></div>
    </div>
  );
}

function ScratchpadBones() {
  return (
    <div className={`${CARD} h-full p-4`}>
      <h2 className="text-[13px] font-semibold">Scratchpad</h2>
      <div className="mt-3 flex gap-2">
        <Bone className="h-[34px] flex-1 rounded-md" />
        <Bone className="h-[34px] w-14 rounded-md" />
      </div>
    </div>
  );
}

function OutcomeBones() {
  return (
    <div className={`${CARD} h-full p-4`}>
      <div className="text-[13px] font-semibold">Outcome</div>
      <Bone className="mt-2 h-[32px] w-60 max-w-full rounded-md" />
      <div className="mt-4 text-[13px] font-semibold">Help needed</div>
      <div className="mt-2 flex gap-1">{[0, 1, 2, 3, 4].map((t) => <Bone key={t} className="h-7 w-8 rounded-md" />)}</div>
    </div>
  );
}

const INTAKE = ["Input", "Output", "Constraints", "Examples"];
const APPROACH = ["Brute force", "Optimized", "Code"];

function Footer({ desktop }: { desktop: boolean }) {
  return (
    <div
      className={
        desktop
          ? "flex shrink-0 items-center justify-end gap-3 border-t border-line bg-surface px-4 py-2"
          : "fixed inset-x-0 bottom-0 z-30 flex items-center justify-end gap-3 border-t border-line bg-paper/95 px-3 py-2.5 backdrop-blur"
      }
    >
      <Bone className="h-9 w-28 rounded-md" />
    </div>
  );
}

export default function SessionLoading() {
  return (
    <Loading label="Loading session">
      {/* Desktop: the same full-viewport split as the session. */}
      <div className="hidden lg:flex h-[calc(100dvh-53px)] flex-col overflow-hidden">
        <div className="flex min-h-0 flex-1 p-1.5" style={{ gap: HANDLE }}>
          <Column className="flex-1 gap-1">
            <TimerBones />
            <Column className="flex-1">
              <Pane grow={60}><ProblemBones /></Pane>
              <Pane grow={40}><EditorBones tabs={APPROACH} /></Pane>
            </Column>
          </Column>
          <Column className="flex-1">
            <Pane grow={38}><EditorBones tabs={INTAKE} /></Pane>
            <Pane grow={31}><ScratchpadBones /></Pane>
            <Pane grow={31}><OutcomeBones /></Pane>
          </Column>
        </div>
        <Footer desktop />
      </div>

      {/* Phones and tablets: the one tall column, in the session's order. */}
      <div className="lg:hidden flex flex-col gap-2 px-2 pt-2 pb-24">
        <TimerBones />
        <Column className="h-[1880px]">
          <Pane grow={29}><ProblemBones /></Pane>
          <Pane grow={19.5}><EditorBones tabs={INTAKE} /></Pane>
          <Pane grow={16}><ScratchpadBones /></Pane>
          <Pane grow={19.5}><EditorBones tabs={APPROACH} /></Pane>
          <Pane grow={16}><OutcomeBones /></Pane>
        </Column>
        <div className="lg:hidden"><Footer desktop={false} /></div>
      </div>
    </Loading>
  );
}
