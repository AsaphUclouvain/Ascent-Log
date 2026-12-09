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
      <div className="border border-stone-300 bg-stone-50 rounded-sm p-8 flex items-start gap-4">
        <div className="shrink-0 w-9 h-9 rounded-full bg-teal-700 flex items-center justify-center">
          <Check className="w-5 h-5 text-stone-50" strokeWidth={2.5} />
        </div>
        <div>
          <p className="font-serif text-xl text-stone-900">Entry logged.</p>
          <p className="font-mono text-xs text-stone-500 mt-1 tracking-wide">
            {slug || "problem"} · {listLabel}
          </p>
          <button
            onClick={onAddAnother}
            className="mt-4 text-sm font-medium text-teal-700 hover:text-teal-800 underline underline-offset-4"
          >
            Add another
          </button>
        </div>
      </div>
    </div>
  );
}
