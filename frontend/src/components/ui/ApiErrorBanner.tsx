"use client";
import { API_URL } from "@/lib/api";

export default function ApiErrorBanner({ error, onRetry }: { error: string; onRetry?: () => void }) {
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 animate-fade-in-up">
      <div className="text-sm font-medium text-amber-900">Backend not reachable</div>
      <div className="mono text-xs text-amber-800 whitespace-pre-wrap mt-2 leading-relaxed">{error}</div>
      <div className="mono text-xs text-ink-muted mt-3">
        Tried: <span className="font-medium text-ink">{API_URL}</span>
      </div>
      <div className="flex gap-2 mt-3">
        {onRetry && (
          <button onClick={onRetry} className="rounded-full bg-ink text-white px-4 py-1.5 text-xs font-medium hover:bg-black">
            Retry
          </button>
        )}
        <a
          href={`${API_URL}/health`}
          target="_blank"
          className="rounded-full border border-line bg-white px-4 py-1.5 text-xs mono hover:bg-paper"
        >
          Open /health →
        </a>
        <a
          href={`${API_URL}/docs`}
          target="_blank"
          className="rounded-full border border-line bg-white px-4 py-1.5 text-xs mono hover:bg-paper"
        >
          /docs
        </a>
      </div>
      <div className="mono text-[11px] text-ink-muted mt-3 leading-relaxed">
        Local dev: <code className="bg-white border border-line rounded px-1">./dev.sh</code> → frontend <code className="bg-white border px-1">http://localhost:3001</code> ↔ backend <code className="bg-white border px-1">http://localhost:8001</code>
        <br />
        Docker: <code className="bg-white border px-1">./run-docker.sh</code> → <code className="bg-white border px-1">http://localhost:3000</code> ↔ <code className="bg-white border px-1">http://localhost:8000</code> (needs <code className="bg-white border px-1">docker compose exec backend python seed.py</code>)
      </div>
    </div>
  );
}
