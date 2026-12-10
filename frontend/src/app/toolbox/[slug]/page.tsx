"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useToolboxTopic, useToolboxAttempts, useToolboxRun, useToolboxRecordAttempt } from "@/lib/queries";
import type { ToolboxRunResult } from "@/lib/api";
import ApiErrorBanner from "@/components/ui/ApiErrorBanner";
import { SkeletonBox, SkeletonList } from "@/components/ui/Skeleton";
import CodeEditor from "@/components/problems/CodeEditor";
import Markdown from "@/components/markdown/Markdown";
import CodeBlock from "@/components/markdown/CodeBlock";
import EmptyIcon from "@/components/ui/EmptyIcon";
import { ButtonBusy } from "@/components/ui/Spinner";

const TABS = ["Learn", "History"] as const;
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
  const [tab, setTab] = useState<Tab>("Learn");
  const { data: topic, isLoading, error, refetch } = useToolboxTopic(slug);
  const { data: attempts, isLoading: histLoading, error: histError, refetch: refetchHist } = useToolboxAttempts(tab === "History" ? slug : null);

  const [code, setCode] = useState("");
  const [codeInit, setCodeInit] = useState(false);
  const [runResult, setRunResult] = useState<ToolboxRunResult | null>(null);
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
          setSavedMsg(a.passed ? "Saved: passed" : "Saved: review next time");
          setRunResult(null);
        },
      }
    );
  };

  if (error) {
    return (
      <div className="space-y-4">
        <Link href="/toolbox" className="text-[13px] text-ink-muted hover:text-ink">← Toolbox</Link>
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

  const status = runResult
    ? runResult.status === "ok"
      ? `${runResult.passed}/${runResult.total} passed`
      : { syntax_error: "Syntax error", timeout: "Timed out", rejected: "Not allowed" }[runResult.status as string] ?? "Runtime error"
    : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Link href="/toolbox" className="text-[13px] text-ink-muted hover:text-ink">Toolbox</Link>
        <span className="text-ink-muted">/</span>
        <h1 className="text-[20px] font-bold">{topic.name}</h1>
        <span className="rounded-full bg-[#EFF1F3] px-2 py-0.5 text-[12px] text-ink-muted">{topic.category}</span>
        <span className="text-[12px] text-ink-muted ml-auto">{topic.status ?? "New"} · {topic.attempts_count ?? 0} tries</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        {/* Left: what to know */}
        <section className="rounded-lg border border-line bg-white overflow-hidden lg:sticky lg:top-[68px] lg:max-h-[calc(100dvh-88px)] flex flex-col">
          <div className="flex gap-1 border-b border-line px-3 bg-[#FBFBFC]" role="tablist" aria-label="Topic sections">
            {TABS.map((t) => (
              <button
                key={t}
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className={`px-2.5 py-2 text-[13px] relative ${tab === t ? "text-ink font-semibold" : "text-ink-muted hover:text-ink"}`}
              >
                {t}
                {tab === t && <span className="absolute bottom-0 left-2 right-2 h-[2px] bg-accent" />}
              </button>
            ))}
          </div>

          {tab === "Learn" && (
            <div className="p-4 overflow-y-auto text-[14px]" role="tabpanel">
              <h3 className="text-[13px] font-semibold">What you write</h3>
              <CodeBlock code={topic.signature} language="python" className="mt-1.5" wrap />
              <Markdown value={topic.prompt} className="leading-relaxed mt-2" />
              {topic.prelude ? <p className="text-[12px] text-ink-muted mt-1" title="ListNode/build_list/to_list, TreeNode/build_tree">Helpers preloaded</p> : null}

              <h3 className="text-[13px] font-semibold mt-5">Spot it when</h3>
              <Markdown value={topic.recognition} className="leading-relaxed mt-1" />

              <h3 className="text-[13px] font-semibold mt-5">The rule that keeps it correct</h3>
              <Markdown value={topic.invariant} className="leading-relaxed mt-1" />

              <h3 className="text-[13px] font-semibold mt-5">Cost</h3>
              <Markdown value={topic.complexity} className="mono text-[13px] mt-1" />

              {topic.examples.length > 0 && (
                <>
                  <h3 className="text-[13px] font-semibold mt-5">Examples</h3>
                  <div className="mt-1 space-y-2">
                    {topic.examples.map((e) => (
                      <div key={e.title}>
                        <div className="text-[13px] text-ink-muted">{e.title}</div>
                        <CodeBlock code={e.code} language="python" className="mt-1" wrap />
                      </div>
                    ))}
                  </div>
                </>
              )}

              {topic.mistakes.length > 0 && (
                <>
                  <h3 className="text-[13px] font-semibold mt-5">Common mistakes</h3>
                  <ul className="mt-1 space-y-1 list-disc pl-5 text-ink-muted">
                    {topic.mistakes.map((m) => <li key={m}><Markdown value={m} /></li>)}
                  </ul>
                </>
              )}

              <details className="mt-5 group">
                <summary className="cursor-pointer text-[13px] font-semibold text-ink-muted hover:text-ink">Show solution</summary>
                <CodeBlock code={topic.reference ?? ""} language="python" className="mt-2" />
              </details>
            </div>
          )}

          {tab === "History" && (
            <div className="p-4 overflow-y-auto space-y-3" role="tabpanel">
              {histError ? (
                <ApiErrorBanner error={(histError as any).message || String(histError)} onRetry={() => refetchHist()} />
              ) : histLoading ? (
                <SkeletonList rows={4} />
              ) : !attempts || attempts.length === 0 ? (
                <EmptyIcon kind="attempts" label="No tries yet" />
              ) : (
                attempts.map((a) => (
                  <div key={a.id} className="rounded-lg border border-line p-3">
                    <div className="flex flex-wrap items-center gap-2 justify-between">
                      <span className={`text-[12px] font-medium border rounded-md px-2 py-0.5 ${a.passed ? "tier-0" : "tier-4"}`}>{a.passed ? "Passed" : "Failed"}</span>
                      <span className="text-[12px] text-ink-muted">confidence {a.confidence ?? "—"}/5 · {fmtDate(a.created_at)}</span>
                    </div>
                    {a.note && <p className="text-sm mt-2">{a.note}</p>}
                    {a.submitted_code && <CodeBlock code={a.submitted_code} language="python" className="mt-2" maxHeight="200px" />}
                  </div>
                ))
              )}
            </div>
          )}
        </section>

        {/* Right: write it */}
        <div className="space-y-4">
          <section className="rounded-lg border border-line bg-white overflow-hidden">
            <div className="flex items-center gap-2 px-3 h-10 border-b border-line bg-[#FBFBFC]">
              <span className="text-[13px] font-semibold">Code</span>
              <span className="text-[12px] text-ink-muted">Python</span>
              <button
                onClick={() => { setCode(topic.starter); setRunResult(null); }}
                className="ml-auto rounded-md px-2 py-1 text-[12px] text-ink-muted hover:text-ink hover:bg-paper"
                title="Reset to starter code"
              >
                Reset
              </button>
            </div>
            <div className="p-2">
              <CodeEditor value={code} onChange={(v: string) => setCode(v)} height={"full"} width={"full"} />
            </div>
          </section>

          <section className="rounded-lg border border-line bg-white overflow-hidden">
            <div className="flex items-center gap-2 px-3 h-11 border-b border-line">
              <span className="text-[13px] font-semibold">Tests</span>
              {status ? (
                <span className={`text-[12px] font-medium ${lastRunPassed ? "text-[#1A7F37]" : "text-[#CF222E]"}`}>{status}</span>
              ) : (
                <span className="text-[12px] text-ink-muted">{topic.tests.length}</span>
              )}
              <button
                onClick={onRun}
                disabled={run.isPending}
                className="ml-auto rounded-md border border-line-strong bg-white px-3 py-1 text-[13px] font-medium hover:bg-paper disabled:opacity-50"
              >
                {run.isPending ? <ButtonBusy text="Running" /> : "Run"}
              </button>
            </div>
            {run.isError && (
              <div className="text-[13px] text-[#CF222E] bg-[#FFEBE9] px-3 py-2 whitespace-pre-wrap">{(run.error as any)?.message || "Run failed."}</div>
            )}
            {runResult?.message && runResult.status !== "ok" && (
              <div className="mono text-[12px] text-[#CF222E] bg-[#FFEBE9] px-3 py-2 whitespace-pre-wrap">{runResult.message}</div>
            )}
            {runResult && runResult.results.length > 0 ? (
              <div className="divide-y divide-line">
                {runResult.results.map((r) => (
                  <div key={r.name} className="px-3 py-2 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3">
                    <span className={`text-[13px] w-4 shrink-0 ${r.passed ? "text-[#1A7F37]" : "text-[#CF222E]"}`}>{r.passed ? "✓" : "✗"}</span>
                    <span className="text-[13px] flex-1">{r.name}</span>
                    <span className="mono text-[11px] text-ink-muted break-all">
                      {r.error ? r.error : r.passed ? fmtVal(r.actual) : `expected ${fmtVal(r.expected)}, got ${fmtVal(r.actual)}`}
                    </span>
                  </div>
                ))}
              </div>
            ) : !runResult && !run.isError ? (
              <EmptyIcon kind="code" size={28} className="py-5" />
            ) : null}
          </section>

          <section className="rounded-lg border border-line bg-white p-3">
            <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
              <div className="flex items-center gap-1" title="How sure you felt">
                <span className="text-[12px] text-ink-muted mr-1">Confidence</span>
                {[1, 2, 3, 4, 5].map((c) => (
                  <button key={c} onClick={() => setConfidence(c)} className={`w-7 h-7 rounded-md border text-xs font-medium ${confidence === c ? "bg-ink text-white border-ink" : "bg-white border-line-strong hover:bg-paper"}`}>{c}</button>
                ))}
              </div>
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={500}
                placeholder="Note"
                aria-label="Note"
                className="flex-1 min-w-0 rounded-md border border-line-strong bg-white px-3 py-1.5 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
              />
              <button
                onClick={onRecord}
                disabled={record.isPending || !code.trim()}
                title="The server re-runs your code and records pass or fail"
                className="rounded-md bg-accent text-white px-4 py-1.5 text-sm font-semibold hover:bg-accent-dark disabled:opacity-50"
              >
                {record.isPending ? <ButtonBusy text="Saving" /> : "Submit"}
              </button>
            </div>
            {record.isError && <div className="text-[13px] text-[#CF222E] mt-2 whitespace-pre-wrap">{(record.error as any)?.message || "Save failed."}</div>}
            {savedMsg && <div className="text-[13px] mt-2 text-ink-muted">{savedMsg}</div>}
          </section>
        </div>
      </div>
    </div>
  );
}
