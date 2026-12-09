"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useToolboxTopic, useToolboxAttempts, useToolboxRun, useToolboxRecordAttempt } from "@/lib/queries";
import type { ToolboxRunResult } from "@/lib/api";
import ApiErrorBanner from "@/components/ui/ApiErrorBanner";
import { SkeletonBox, SkeletonList } from "@/components/ui/Skeleton";
import CodeEditor from "@/components/problems/CodeEditor";
import MarkdownPreview from "@/components/problems/MarkdownPreview";

const TABS = ["Understand", "Implement", "History"] as const;
type Tab = (typeof TABS)[number];

function fmtVal(v: any) {
  try {
    return JSON.stringify(v) ?? String(v);
  } catch {
    return String(v);
  }
}

function fmtDate(iso?: string | null) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return "—";
  }
}

export default function ToolboxTopicPage({ params }: { params: { slug: string } }) {
  const slug = decodeURIComponent(params.slug);
  const [tab, setTab] = useState<Tab>("Understand");
  const { data: topic, isLoading, error, refetch } = useToolboxTopic(slug);
  const { data: attempts, isLoading: histLoading, error: histError, refetch: refetchHist } = useToolboxAttempts(tab === "History" ? slug : null);

  const [code, setCode] = useState("");
  const [codeInit, setCodeInit] = useState(false);
  const [runResult, setRunResult] = useState<ToolboxRunResult | null>(null);
  const [showRef, setShowRef] = useState(false);
  const [confidence, setConfidence] = useState(3);
  const [note, setNote] = useState("");
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const run = useToolboxRun();
  const record = useToolboxRecordAttempt();

  useEffect(() => {
    if (topic && !codeInit) {
      setCode(topic.starter);
      setCodeInit(true);
    }
  }, [topic, codeInit]);

  const onRun = () => {
    setSavedMsg(null);
    run.mutate(
      { slug, code },
      { onSuccess: (r) => setRunResult(r) }
    );
  };

  const onRecord = () => {
    setSavedMsg(null);
    record.mutate(
      { slug, code, confidence, note: note.trim() || undefined },
      {
        onSuccess: (a) => {
          setSavedMsg(a.passed ? "Recorded — passed." : "Recorded — needs review next time.");
          setRunResult(null);
        },
      }
    );
  };

  if (error) {
    return (
      <div className="space-y-4">
        <Link href="/toolbox" className="mono text-xs text-ink-muted hover:text-ink">← Toolbox</Link>
        <ApiErrorBanner error={(error as any).message || String(error)} onRetry={() => refetch()} />
      </div>
    );
  }

  if (isLoading || !topic) {
    return (
      <div className="space-y-4">
        <SkeletonBox className="h-8 w-64" />
        <SkeletonBox className="h-[200px]" />
        <SkeletonList rows={3} />
      </div>
    );
  }

  const lastRunPassed = runResult && runResult.status === "ok" && runResult.passed === runResult.total && runResult.total > 0;

  return (
    <div className="space-y-5">
      <div className="animate-fade-in-up">
        <Link href="/toolbox" className="mono text-xs text-ink-muted hover:text-ink">← Toolbox</Link>
        <div className="mono text-[11px] tracking-[0.18em] uppercase text-ink-muted mt-2">{topic.category}</div>
        <h1 className="text-[26px] font-serif font-semibold leading-none mt-1">{topic.name}</h1>
        <MarkdownPreview value={topic.description} className="text-sm text-ink-muted mt-2 max-w-[70ch]" />
        <div className="mono text-[11px] text-ink-muted mt-2">
          Status: <span className="text-ink">{topic.status ?? "New"}</span> • {topic.attempts_count ?? 0} attempt{(topic.attempts_count ?? 0) !== 1 ? "s" : ""}
        </div>
      </div>

      <div className="flex gap-1.5 border-b border-line" role="tablist" aria-label="Topic sections">
        {TABS.map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm transition relative ${
              tab === t ? "text-ink font-medium" : "text-ink-muted hover:text-ink"
            }`}
          >
            {t}
            {tab === t && <span className="absolute bottom-[-1px] left-2 right-2 h-[2px] bg-ink rounded-full" />}
          </button>
        ))}
      </div>

      {tab === "Understand" && (
        <div className="space-y-4 animate-fade-in" role="tabpanel">
          <section className="rounded-[14px] border border-line bg-white p-5">
            <div className="mono text-[11px] tracking-widest uppercase text-ink-muted">Contract</div>
            <MarkdownPreview value={topic.contract} className="mono text-[13px] mt-2 bg-paper border border-line rounded-xl p-3" />
          </section>
          <div className="grid md:grid-cols-2 gap-4">
            <section className="rounded-[14px] border border-line bg-white p-5">
              <div className="mono text-[11px] tracking-widest uppercase text-ink-muted">When to recognize it</div>
              <MarkdownPreview value={topic.recognition} className="text-sm leading-relaxed mt-2" />
            </section>
            <section className="rounded-[14px] border border-line bg-white p-5">
              <div className="mono text-[11px] tracking-widest uppercase text-ink-muted">Key invariant</div>
              <MarkdownPreview value={topic.invariant} className="text-sm leading-relaxed mt-2" />
            </section>
          </div>
          <section className="rounded-[14px] border border-line bg-white p-5">
            <div className="mono text-[11px] tracking-widest uppercase text-ink-muted">Complexity</div>
            <MarkdownPreview value={topic.complexity} className="mono text-[13px] mt-2" />
          </section>
          <section className="rounded-[14px] border border-line bg-white p-5">
            <div className="mono text-[11px] tracking-widest uppercase text-ink-muted">Small examples</div>
            <div className="mt-2 space-y-2">
              {topic.examples.map((e) => (
                <div key={e.title}>
                  <div className="text-sm font-medium">{e.title}</div>
                  <pre className="mono text-xs bg-paper border border-line rounded-xl p-3 mt-1 overflow-auto whitespace-pre-wrap">{e.code}</pre>
                </div>
              ))}
            </div>
          </section>
          <section className="rounded-[14px] border border-line bg-white p-5">
            <div className="mono text-[11px] tracking-widest uppercase text-ink-muted">Reference implementation</div>
            <pre className="mono text-xs bg-ink text-white rounded-xl p-4 mt-2 overflow-auto whitespace-pre">{topic.reference}</pre>
          </section>
          <section className="rounded-[14px] border border-line bg-white p-5">
            <div className="mono text-[11px] tracking-widest uppercase text-ink-muted">Common mistakes</div>
            <ul className="mt-2 space-y-1.5 list-disc pl-5 text-sm text-ink-muted">
              {topic.mistakes.map((m) => (
                <li key={m}><MarkdownPreview value={m} /></li>
              ))}
            </ul>
          </section>
        </div>
      )}

      {tab === "Implement" && (
        <div className="space-y-4 animate-fade-in" role="tabpanel">
          <section className="rounded-[14px] border border-line bg-white p-5">
            <div className="mono text-[11px] tracking-widest uppercase text-ink-muted">Exercise</div>
            <MarkdownPreview value={topic.prompt} className="text-sm leading-relaxed mt-2" />
            <div className="mono text-[13px] mt-2 bg-paper border border-line rounded-xl p-3 whitespace-pre-wrap">{topic.signature}</div>
            {topic.prelude ? (
              <p className="mono text-[11px] text-ink-muted mt-2">Helpers are preloaded in the test runner (e.g. ListNode/build_list/to_list, TreeNode/build_tree).</p>
            ) : null}
          </section>

          <section className="rounded-[14px] border border-line bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="mono text-[11px] tracking-widest uppercase text-ink-muted">Your implementation</div>
              <div className="flex gap-2">
                <button
                  onClick={() => { setCode(topic.starter); setRunResult(null); }}
                  className="rounded-full border border-line bg-paper px-3 py-1 text-xs mono hover:bg-white transition"
                >
                  Reset
                </button>
                <button
                  onClick={() => setShowRef((v) => !v)}
                  className="rounded-full border border-line bg-paper px-3 py-1 text-xs mono hover:bg-white transition"
                >
                  {showRef ? "Hide reference" : "Show reference"}
                </button>
              </div>
            </div>
            <CodeEditor
              value={code}
              onChange={(s: string) => setCode(s)}
              height={"full"}
              width={"full"}
            />
            {showRef && (
              <pre className="mono text-xs bg-ink text-white rounded-xl p-4 mt-3 overflow-auto whitespace-pre">{topic.reference}</pre>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                onClick={onRun}
                disabled={run.isPending}
                className="rounded-full bg-ink text-white px-5 py-2 text-sm font-medium hover:bg-black transition disabled:opacity-50"
              >
                {run.isPending ? "Running…" : "Run Tests"}
              </button>
              <span className="mono text-[11px] text-ink-muted">Runs {topic.tests.length} small tests in an isolated sandbox.</span>
            </div>
            {run.isError && (
              <div className="mono text-xs text-red-900 bg-red-50 border border-red-200 rounded-xl p-3 mt-3 whitespace-pre-wrap">
                {(run.error as any)?.message || "Run failed."}
              </div>
            )}
            {runResult && (
              <div className="mt-3 rounded-xl border border-line overflow-hidden">
                <div className={`px-3 py-2 mono text-xs border-b border-line ${lastRunPassed ? "tier-0" : "tier-4"}`}>
                  {runResult.status === "ok"
                    ? `${runResult.passed}/${runResult.total} tests passed`
                    : runResult.status === "syntax_error"
                      ? "Syntax error"
                      : runResult.status === "timeout"
                        ? "Timed out"
                        : runResult.status === "rejected"
                          ? "Not allowed"
                          : "Runtime error"}
                  {runResult.message && runResult.status !== "ok" ? ` — ${runResult.message}` : ""}
                </div>
                {runResult.results.length > 0 && (
                  <div className="divide-y divide-line bg-white">
                    {runResult.results.map((r) => (
                      <div key={r.name} className="px-3 py-2 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3">
                        <span className="mono text-xs w-6 shrink-0">{r.passed ? "✓" : "✗"}</span>
                        <span className="text-sm flex-1">{r.name}</span>
                        <span className="mono text-[11px] text-ink-muted">
                          {r.error ? r.error : r.passed ? fmtVal(r.actual) : `expected ${fmtVal(r.expected)}, got ${fmtVal(r.actual)}`}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          <section className="rounded-[14px] border border-line bg-white p-5">
            <div className="mono text-[11px] tracking-widest uppercase text-ink-muted">Record practice attempt</div>
            <div className="mt-3 flex flex-col sm:flex-row gap-3 sm:items-end">
              <label className="text-sm">
                <span className="mono text-[11px] text-ink-muted block mb-1">Confidence (1–5)</span>
                <select
                  value={confidence}
                  onChange={(e) => setConfidence(Number(e.target.value))}
                  className="rounded-xl border border-line bg-paper px-3 py-2 text-sm outline-none focus:bg-white focus:border-ink"
                >
                  {[1, 2, 3, 4, 5].map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label className="text-sm flex-1">
                <span className="mono text-[11px] text-ink-muted block mb-1">Note (optional, short)</span>
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={500}
                  placeholder="e.g. forgot the <= bound"
                  className="w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm outline-none focus:bg-white focus:border-ink"
                />
              </label>
              <button
                onClick={onRecord}
                disabled={record.isPending || !code.trim()}
                className="rounded-full border border-ink bg-white px-5 py-2 text-sm font-medium hover:bg-paper transition disabled:opacity-50"
              >
                {record.isPending ? "Saving…" : "Record attempt"}
              </button>
            </div>
            <p className="mono text-[11px] text-ink-muted mt-2">The server re-runs your code and records pass/fail itself.</p>
            {record.isError && (
              <div className="mono text-xs text-red-900 bg-red-50 border border-red-200 rounded-xl p-3 mt-3 whitespace-pre-wrap">
                {(record.error as any)?.message || "Save failed."}
              </div>
            )}
            {savedMsg && <div className="mono text-xs mt-3 text-ink">{savedMsg}</div>}
          </section>
        </div>
      )}

      {tab === "History" && (
        <div className="space-y-3 animate-fade-in" role="tabpanel">
          {histError ? (
            <ApiErrorBanner error={(histError as any).message || String(histError)} onRetry={() => refetchHist()} />
          ) : histLoading ? (
            <SkeletonList rows={4} />
          ) : !attempts || attempts.length === 0 ? (
            <div className="rounded-[14px] border border-dashed border-line bg-paper py-12 text-center mono text-sm text-ink-muted">
              No attempts yet — write it from memory in Implement.
            </div>
          ) : (
            attempts.map((a) => (
              <div key={a.id} className="rounded-[14px] border border-line bg-white p-4">
                <div className="flex flex-wrap items-center gap-2 justify-between">
                  <span className={`mono text-[11px] border rounded-full px-2 py-0.5 ${a.passed ? "tier-0" : "tier-4"}`}>
                    {a.passed ? "Passed" : "Failed"}
                  </span>
                  <span className="mono text-[11px] text-ink-muted">confidence {a.confidence ?? "—"}/5 • {fmtDate(a.created_at)}</span>
                </div>
                {a.note && <p className="text-sm mt-2">{a.note}</p>}
                {a.submitted_code && (
                  <pre className="mono text-xs bg-paper border border-line rounded-xl p-3 mt-2 overflow-auto max-h-[200px] whitespace-pre">{a.submitted_code}</pre>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
