import Link from "next/link";
import { Check } from "lucide-react";
import { sessionPath } from "@/lib/routes";

interface AddProblemSuccessProps {
  slug: string;
  sourceName?: string;
  onAddAnother: () => void;
}

export default function AddProblemSuccess({
  slug,
  sourceName,
  onAddAnother,
}: AddProblemSuccessProps) {
  return (
    <div className="max-w-3xl mx-auto p-8">
      <div className="border border-line bg-surface rounded-lg p-6 flex items-start gap-4">
        <div className="shrink-0 w-9 h-9 rounded-full bg-success flex items-center justify-center">
          <Check className="w-5 h-5 text-white" strokeWidth={2.5} />
        </div>
        <div>
          <p className="text-xl text-ink">Problem added</p>
          <p className="font-mono text-xs text-ink-muted mt-1 tracking-wide">
            {slug || "problem"} · {sourceName}
          </p>
          <p className="text-sm text-ink-muted mt-2">It is in your Manual entries group.</p>
          <div className="mt-4 flex gap-4">
            <button
              onClick={onAddAnother}
              className="text-sm font-medium text-accent hover:text-accent-dark underline underline-offset-4"
            >
              Add another
            </button>
            <Link
              href={sessionPath({ group: "manual-entries" })}
              className="text-sm font-medium text-accent hover:text-accent-dark underline underline-offset-4"
            >
              Practice it
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
