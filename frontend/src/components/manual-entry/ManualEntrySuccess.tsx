import { Check } from "lucide-react";

interface ManualEntrySuccessProps {
  slug: string;
  listLabel?: string;
  onAddAnother: () => void;
}

export default function ManualEntrySuccess({
  slug,
  listLabel,
  onAddAnother,
}: ManualEntrySuccessProps) {
  return (
    <div className="max-w-3xl mx-auto p-8">
      <div className="border border-line bg-white rounded-lg p-6 flex items-start gap-4">
        <div className="shrink-0 w-9 h-9 rounded-full bg-[#1A7F37] flex items-center justify-center">
          <Check className="w-5 h-5 text-white" strokeWidth={2.5} />
        </div>
        <div>
          <p className="text-xl text-ink">Problem added</p>
          <p className="font-mono text-xs text-ink-muted mt-1 tracking-wide">
            {slug || "problem"} · {listLabel}
          </p>
          <button
            onClick={onAddAnother}
            className="mt-4 text-sm font-medium text-accent hover:text-accent-dark underline underline-offset-4"
          >
            Add another
          </button>
        </div>
      </div>
    </div>
  );
}
