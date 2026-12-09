import { SkeletonBox, SkeletonLine } from "@/components/ui/Skeleton";

function PanelSkeleton({ className = "" }: { className?: string }) {
  return (
    <div className={`rounded-[14px] border border-line bg-white p-5 ${className}`}>
      <SkeletonLine w="28%" />
      <SkeletonBox className="h-10 mt-4" />
      <div className="mt-3 space-y-2">
        <SkeletonBox className="h-[68px]" />
        <SkeletonBox className="h-[68px]" />
        <SkeletonBox className="h-[68px]" />
      </div>
    </div>
  );
}

export default function SessionLoading() {
  return (
    <div className="space-y-6" aria-label="Loading session" role="status">
      <span className="sr-only">Loading session</span>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="flex min-h-[1000px] flex-col gap-2">
          <div className="rounded-[14px] border border-line bg-white p-5">
            <SkeletonLine w="34%" />
            <div className="mt-3 grid grid-cols-2 gap-3">
              <SkeletonBox className="h-16" />
              <SkeletonBox className="h-16" />
            </div>
            <SkeletonBox className="mt-3 h-10" />
          </div>
          <PanelSkeleton className="min-h-[590px] flex-1" />
          <PanelSkeleton className="min-h-[300px]" />
        </div>
        <div className="flex min-h-[1000px] flex-col gap-2">
          <PanelSkeleton className="min-h-[360px]" />
          <PanelSkeleton className="min-h-[290px]" />
          <PanelSkeleton className="min-h-[300px] flex-1" />
        </div>
      </div>
      <div className="flex justify-end">
        <SkeletonBox className="h-12 w-72 rounded-full" />
      </div>
    </div>
  );
}