import type { ReactNode } from "react";
import { BoneText } from "@/components/ui/Skeleton";

const VALUE = "text-[22px] font-bold leading-tight mt-0.5 truncate tabular-nums";
const SUB = "text-[12px] text-ink-muted";

/**
 * A small figure card: label, big value, one muted line under it. With
 * `loading` the label stays and the value becomes a bone of the same height;
 * the line under it stays when it is known text, else it is a bone too, so the
 * card does not resize when the number arrives.
 */
export default function StatCard({ label, value, sub, loading = false, title, className = "" }: {
  label: string;
  value?: ReactNode;
  sub?: ReactNode;
  loading?: boolean;
  /** Hover text that says what the figure counts. */
  title?: string;
  className?: string;
}) {
  return (
    <div className={`rounded-lg border border-line bg-surface px-4 py-3 ${className}`} title={title}>
      <div className="text-[12px] text-ink-muted">{label}</div>
      {loading
        ? <BoneText className={VALUE} w="40%" />
        : <div className={VALUE}>{value}</div>}
      {sub ? <div className={SUB}>{sub}</div> : loading && <BoneText className={SUB} w="65%" />}
    </div>
  );
}
