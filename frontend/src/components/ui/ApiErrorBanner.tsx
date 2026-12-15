"use client";

export default function ApiErrorBanner({ error, onRetry }: { error: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 animate-fade-in-up">
      <div className="text-sm font-medium text-amber-900">Something went wrong loading this page</div>
      <div className="text-xs text-amber-800 whitespace-pre-wrap mt-2 leading-relaxed break-words">{error}</div>
      <div className="mono text-[11px] text-ink-muted mt-2">
        If the server was asleep, it can take up to a minute to wake up.
      </div>
      {onRetry && (
        <button onClick={onRetry} className="mt-3 rounded-full bg-ink text-on-ink px-4 py-1.5 text-xs font-medium hover:opacity-90">
          Retry
        </button>
      )}
    </div>
  );
}
