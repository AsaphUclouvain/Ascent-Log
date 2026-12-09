"use client";

export function SkeletonBox({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-xl bg-white/60 backdrop-blur border border-line/60 ${className}`} />;
}

export function SkeletonLine({ w = "100%", className = "" }: { w?: string; className?: string }) {
  return <div className={`h-3 animate-pulse rounded-full bg-line/60 ${className}`} style={{ width: w }} />;
}

export function SkeletonCard() {
  return (
    <div className="rounded-[14px] border border-line bg-white p-5 space-y-3 animate-fade-in">
      <div className="space-y-2">
        <SkeletonLine w="42%" className="h-3" />
        <SkeletonLine w="68%" className="h-5 bg-paper" />
        <SkeletonLine w="92%" className="h-3" />
      </div>
      <div className="grid grid-cols-3 gap-3 pt-3 border-t border-line/60">
        <SkeletonBox className="h-[88px]" />
        <SkeletonBox className="h-[88px]" />
        <SkeletonBox className="h-[88px]" />
      </div>
    </div>
  );
}

export function SkeletonSessionPicker() {
  return (
    <div className="rounded-[14px] border border-line bg-white p-5 animate-pulse">
      <SkeletonLine w="28%" className="h-3" />
      <div className="mt-3 grid sm:grid-cols-2 gap-2">
        {[...Array(6)].map((_, i) => (
          <SkeletonBox key={i} className="h-[68px]" />
        ))}
      </div>
    </div>
  );
}

export function SkeletonTimer() {
  return (
    <div className="rounded-[14px] border border-line bg-white p-5">
      <SkeletonLine w="34%" />
      <div className="grid grid-cols-2 gap-3 mt-3">
        <SkeletonBox className="h-[96px]" />
        <SkeletonBox className="h-[96px]" />
      </div>
      <SkeletonBox className="h-10 mt-4 rounded-full" />
    </div>
  );
}

export function SkeletonList({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-2">
      {[...Array(rows)].map((_, i) => (
        <div key={i} className="rounded-xl border border-line bg-paper/60 backdrop-blur px-3 py-3 flex items-center gap-3 animate-pulse" style={{ animationDelay: `${i*40}ms` }}>
          <div className="flex-1 space-y-2">
            <SkeletonLine w={`${70 + (i % 3) * 8}%`} className="h-4 bg-white" />
            <SkeletonLine w={`${52 + (i % 4) * 6}%`} className="h-3" />
          </div>
          <SkeletonBox className="h-6 w-16 rounded-full shrink-0" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonRadar() {
  return (
    <div className="rounded-[14px] border border-line bg-white p-5 animate-pulse">
      <SkeletonLine w="48%" className="mx-auto" />
      <SkeletonBox className="h-[320px] w-[320px] rounded-full mx-auto mt-4" />
      <SkeletonLine w="72%" className="mx-auto mt-3" />
    </div>
  );
}

export function SkeletonScatter() {
  return (
    <div className="rounded-[14px] border border-line bg-white p-4">
      <SkeletonLine w="36%" className="mx-auto" />
      <SkeletonBox className="h-[340px] mt-3" />
    </div>
  );
}
