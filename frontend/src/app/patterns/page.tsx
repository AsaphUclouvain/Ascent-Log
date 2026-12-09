"use client";
import { useState } from "react";
import { PatternStat } from "@/lib/api";
import { usePatternStats } from "@/lib/queries";
import ApiErrorBanner from "@/components/ui/ApiErrorBanner";
import { SkeletonBox, SkeletonList, SkeletonRadar } from "@/components/ui/Skeleton";

function Radar({ data }: { data: PatternStat[] }) {
  const size = 320;
  const cx = size/2, cy = size/2;
  const radius = 120;
  const N = data.length || 1;
  // single honest signal: map_score (mastery * recency * evidence), fallback to decay_score
  const values = data.map(d=> (d.map_score ?? d.decay_score ?? d.tier_0_1_rate ?? 0));
  const points = values.map((v,i)=>{
    const angle = (Math.PI*2 * i / N) - Math.PI/2;
    const r = radius * Math.max(0, Math.min(1, v));
    return [cx + r*Math.cos(angle), cy + r*Math.sin(angle)];
  });
  const polygon = points.map(p=>p.join(",")).join(" ");
  const grids = [0.25,0.5,0.75,1];
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="mx-auto">
      <circle cx={cx} cy={cy} r={radius+22} fill="#F7F3EA" stroke="#E8E2D6" />
      {grids.map(g=> <circle key={g} cx={cx} cy={cy} r={radius*g} fill="none" stroke="#E8E2D6" strokeDasharray={g===1 ? "0" : "3 4"} /> )}
      {data.map((_,i)=>{
        const angle = (Math.PI*2 * i / N) - Math.PI/2;
        const x = cx + radius*Math.cos(angle);
        const y = cy + radius*Math.sin(angle);
        return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke="#D6CFBC" strokeWidth={1} />
      })}
      <polygon points={polygon} fill="rgba(124,154,122,0.18)" stroke="#7C9A7A" strokeWidth={2} style={{animation: 'radar-draw 900ms cubic-bezier(0.16,1,0.3,1) both'}} />
      {points.map(([x,y],i)=> {
        const isLow = data[i]?.is_low_confidence;
        return <circle key={i} cx={x} cy={y} r={isLow ? 4.5 : 3.5} fill={isLow ? "#B8A0A0" : "#1A1A18"} stroke="white" strokeWidth={1.2} strokeDasharray={isLow ? "2 2" : "0"} opacity={isLow ? 0.6 : 1} style={{animation: `scatter-pop 400ms ease-out both`, animationDelay: `${i*50}ms`}} />
      })}
      {data.map((d,i)=>{
        const angle = (Math.PI*2 * i / N) - Math.PI/2;
        const labR = radius + 28;
        const x = cx + labR*Math.cos(angle);
        const y = cy + labR*Math.sin(angle);
        const isLow = d.is_low_confidence;
        return <text key={d.pattern} x={x} y={y} textAnchor="middle" dominantBaseline="middle" fontSize={8} fontFamily="IBM Plex Mono" fill={isLow ? "#A0A0A0" : "#6B6B63"} fontStyle={isLow ? "italic" : "normal"}>{d.pattern.slice(0,14)}{isLow ? " ·•" : ""}</text>
      })}
    </svg>
  );
}

export default function PatternsPage(){
  const [list, setList] = useState<"neetcode-150"|"leetcode-practice"|"sql-practice"|"all">("neetcode-150");
  const { data: statsData, isLoading: loading, error, refetch } = usePatternStats(list);
  const stats = (statsData ?? []) as PatternStat[];
  // single honest signal: map_score (mastery * recency * evidence), fallback to decay_score
  const score = (s: PatternStat) => (s.map_score ?? s.decay_score ?? 0);
  const sortedByDecay = [...stats].sort((a,b)=> score(a)-score(b));
  const weakest = sortedByDecay.filter(s=>s.total_attempts>0).slice(0,3);
  // strong & recent: high map_score and not low confidence, to avoid vanity from low-sample
  const mastered = [...stats].filter(s=>s.total_attempts>0 && !s.is_low_confidence).sort((a,b)=> score(b)-score(a)).slice(0,3);
  const lowData = [...stats].filter(s=>s.is_low_confidence && s.total_attempts>0).slice(0,4);
  if(loading) return (
    <div className="space-y-6">
      <div className="h-6 w-48 bg-line/60 rounded-full animate-pulse" />
      <div className="grid lg:grid-cols-[420px_1fr] gap-6 items-start">
        <SkeletonRadar />
        <div className="space-y-4">
          <div className="rounded-[14px] border border-line bg-white p-5">
            <SkeletonBox className="h-5 w-40" />
            <SkeletonList rows={3} />
          </div>
          <SkeletonBox className="h-[140px]" />
        </div>
      </div>
    </div>
  );
  if(error) return <div className="space-y-4"><ApiErrorBanner error={(error as any).message || String(error)} onRetry={()=>refetch()} /></div>;
  const radarData = stats.filter(s=> s.pattern).slice(0,12);
  return (
    <div className="space-y-6">
      <div className="animate-fade-in-up">
        <div className="mono text-[11px] tracking-[0.18em] uppercase text-ink-muted">Mastery map — not a green grid</div>
        <h1 className="text-[26px] font-serif font-semibold leading-none mt-1">Pattern Radar</h1>
        <p className="text-sm text-ink-muted mt-2 max-w-[72ch]">Each axis is a pattern category. Radius = <b className="text-ink">Tier 0–1 rate × recency decay</b> — so a pattern you mastered 3 months ago and haven&apos;t touched visibly fades, prompting review <em>before</em> it&apos;s forgotten.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2 animate-fade-in-up stagger-1">
        <span className="mono text-[11px] text-ink-muted">List:</span>
        {(["neetcode-150","all","leetcode-practice","sql-practice"] as const).map(slug=> (
          <button key={slug} onClick={()=>setList(slug)} className={`rounded-full px-3 py-1 text-xs mono border transition ${list===slug ? "bg-ink text-white border-ink" : "bg-white border-line hover:bg-paper"}`}>{slug==="neetcode-150" ? "NeetCode 150 (default)" : slug==="all" ? "All lists" : slug==="sql-practice" ? "SQL Practice" : "Daily Practice"}</button>
        ))}
        <span className="mono text-[11px] text-ink-muted ml-1">Daily skew would bias radar — default stays curated.</span>
      </div>
      <div className="grid lg:grid-cols-[420px_1fr] gap-6 items-start">
        <div className="rounded-[14px] border border-line bg-white p-5 animate-fade-in-up stagger-1 hover-lift">
          <div className="mono text-[11px] tracking-widest uppercase text-ink-muted text-center">Decay-weighted radar (12 patterns)</div>
          {radarData.length===0 ? <div className="mono text-xs text-ink-muted py-12 text-center">No attempts yet.</div> : <Radar data={radarData} />}
          <div className="mono text-[11px] text-ink-muted text-center mt-2 leading-relaxed">Faded axis = decaying mastery. Revisit before it hits zero. No green squares, no streak guilt.</div>
        </div>
        <div className="space-y-4">
          <div className="rounded-[14px] border border-line bg-white p-5 animate-fade-in-up stagger-2 hover-lift">
            <h3 className="text-sm font-semibold">What&apos;s decaying — review soon</h3>
            <div className="mt-3 space-y-2">
              {weakest.length===0 ? <div className="mono text-xs text-ink-muted border border-dashed border-line rounded-xl py-6 text-center">Log attempts to see decay.</div> : weakest.map((s, idx)=>(
                <div key={s.pattern} className="flex items-center gap-3 rounded-xl border border-line bg-paper px-3 py-3 hover-lift animate-fade-in-up" style={{animationDelay: `${idx*70}ms`}}>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium">{s.pattern}</div>
                    <div className="mono text-[11px] text-ink-muted">{s.total_attempts} attempts • T0–1 {Math.round(s.tier_0_1_rate*100)}% • last {s.last_attempted_at ? new Date(s.last_attempted_at).toLocaleDateString() : "never"}</div>
                  </div>
                  <div className="text-right">
                    <div className="mono text-xs font-medium">{(s.decay_score||0).toFixed(2)}</div>
                    <div className="mono text-[11px] text-ink-muted">decay score</div>
                  </div>
                  <div className="w-16 h-1.5 rounded-full bg-line overflow-hidden">
                    <div className="h-full bg-amber-600 transition-all duration-700" style={{width:`${Math.round((s.decay_score||0)*100)}%`}} />
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-[14px] border border-line bg-white p-5 animate-fade-in-up stagger-3 hover-lift">
            <h3 className="text-sm font-semibold">Strong &amp; recent</h3>
            <div className="mt-3 space-y-2">
              {mastered.length===0 ? <div className="mono text-xs text-ink-muted">—</div> : mastered.map((s, idx)=>(
                <div key={s.pattern} className="flex items-center gap-3 rounded-xl border border-line bg-paper px-3 py-2.5 hover-lift animate-fade-in-up" style={{animationDelay: `${idx*60}ms`}}>
                  <div className="flex-1"><div className="text-sm font-medium">{s.pattern}</div><div className="mono text-[11px] text-ink-muted">{s.total_attempts} attempts • {Math.round(s.tier_0_1_rate*100)}% T0–1</div></div>
                  <div className="mono text-xs">{(s.decay_score||0).toFixed(2)}</div>
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-[14px] border border-line bg-white p-0 overflow-hidden animate-fade-in-up stagger-4 hover-lift">
            <div className="px-5 py-3 border-b border-line flex items-center justify-between">
              <h3 className="text-sm font-semibold">All patterns — tier 0–1 rate &amp; avg intake</h3>
              <span className="mono text-[11px] text-ink-muted">{stats.length} patterns</span>
            </div>
            <div className="divide-y divide-line">
              {stats.sort((a,b)=> (b.tier_0_1_rate||0)-(a.tier_0_1_rate||0)).map((s, idx)=>(
                <div key={s.pattern} className="grid grid-cols-[1.2fr_0.6fr_0.6fr_0.7fr] gap-2 px-5 py-2.5 text-sm items-center hover:bg-paper animate-fade-in" style={{animationDelay: `${idx*20}ms`}}>
                  <span className="font-medium truncate">{s.pattern}</span>
                  <span className="mono text-xs text-center">{Math.round(s.tier_0_1_rate*100)}%</span>
                  <span className="mono text-xs text-center">{s.avg_intake_seconds!=null ? `${Math.round(s.avg_intake_seconds)}s` : "—"}</span>
                  <span className="mono text-xs text-right">{s.total_attempts} tries</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="rounded-xl border border-line-strong bg-[#F7F3EA] p-4 mono text-xs leading-relaxed text-ink-muted animate-fade-in stagger-5">
        Vanity metric rejected: “how many solved total” is not shown. The radar’s faded axes are the <em>only</em> prompt that matters — “what&apos;s decaying?”
      </div>
    </div>
  );
}
