"use client";

interface Props {
  result: any;
  onLogAnother: () => void;
}

export function DoneScreen({ result, onLogAnother }: Props) {
  return (
    <div className="max-w-[720px] mx-auto">
      <div className="rounded-[14px] border border-line bg-white p-8 text-center">
        <div className="mono text-[11px] tracking-widest uppercase text-ink-muted">Entry logged</div>
        <h2 className="text-[24px] font-serif font-semibold mt-2">Ascent recorded — Tier {result.tier_reached}</h2>
        <p className="text-sm text-ink-muted mt-2">Redo scheduled automatically by tier. No streaks to break — missed days just shift forward.</p>
        <div className="mt-6 flex gap-3 justify-center">
          <button onClick={onLogAnother} className="rounded-full border border-line px-5 py-2 text-sm hover:bg-paper">
            Log another
          </button>
          <a href="/redo" className="rounded-full bg-ink text-white px-5 py-2 text-sm hover:bg-black">
            View redo queue →
          </a>
        </div>
        <pre className="text-left mt-6 bg-paper border border-line rounded-xl p-4 mono text-xs overflow-auto">{JSON.stringify(result, null, 2)}</pre>
      </div>
    </div>
  );
}
