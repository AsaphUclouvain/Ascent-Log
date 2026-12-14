import type { ReactNode } from "react";
import { BoneText } from "@/components/ui/Skeleton";

const VALUE = "text-[22px] font-bold leading-tight mt-0.5 truncate tabular-nums";
const SUB = "text-[12px] text-ink-muted";

/**
 * A small figure card: label, big value, one muted line under it. With
 * `loading` the label stays and the value and line become bones of the same
 * height, so the card does not resize when the number arrives.
 */
export default function StatCard({ label, value, sub, loading = false }: {
  label: string;
  value?: ReactNode;
  sub?: ReactNode;
  loading?: boolean;
}) {
  return (
    <div className="rounded-lg border border-line bg-white px-4 py-3">
      <div className="text-[12px] text-ink-muted">{label}</div>
      {loading ? (
        <>
          <BoneText className={VALUE} w="40%" />
          <BoneText className={SUB} w="65%" />
        </>
      ) : (
        <>
          <div className={VALUE}>{value}</div>
          {sub && <div className={SUB}>{sub}</div>}
        </>
      )}
    </div>
  );
}
