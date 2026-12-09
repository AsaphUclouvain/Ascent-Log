"use client";
import type { Calibration } from "@/lib/api";
import { useCalibration } from "@/lib/queries";
import ApiErrorBanner from "@/components/ui/ApiErrorBanner";
import { SkeletonBox, SkeletonList, SkeletonScatter } from "@/components/ui/Skeleton";

function Scatter({ data }: { data: Calibration["points"] }) {
  const W = 520, H = 340, pad = 36;
  const xScale = (c:number) => pad + ((c-1)/4)*(W - pad*2);
  const yScaleInv = (t:number) => pad + ((4-t)/4)*(H - pad*2);
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="w-full h-auto">
      <rect x={0} y={0} width={W} height={H} rx={12} fill="#F7F3EA" stroke="#E8E2D6" />
      {[0,1,2,3,4].map(t=>{
        const y = yScaleInv(t);
        return <g key={t}><line x1={pad} x2={W-pad} y1={y} y2={y} stroke="#E8E2D6" strokeDasharray="3 4"/><text x={8} y={y+3} fontSize={9} fontFamily="IBM Plex Mono" fill="#6B6B63">T{t}</text></g>
      })}
      {[1,2,3,4,5].map(c=>{
        const x = xScale(c);
        return <g key={c}><line x1={x} x2={x} y1={pad} y2={H-pad} stroke="#E8E2D6" strokeDasharray="3 4"/><text x={x} y={H-10} textAnchor="middle" fontSize={9} fontFamily="IBM Plex Mono" fill="#6B6B63">{c}</text></g>
      })}
      <text x={W/2} y={H-2} textAnchor="middle" fontSize={9} fontFamily="IBM Plex Mono" fill="#6B6B63">confidence_before (1–5)</text>
      <text transform={`rotate(-90)`} x={-H/2} y={12} textAnchor="middle" fontSize={9} fontFamily="IBM Plex Mono" fill="#6B6B63">tier_reached (0 at top = good)</text>
      <line x1={xScale(1)} y1={yScaleInv(4)} x2={xScale(5)} y2={yScaleInv(0)} stroke="#D6CFBC" strokeWidth={1} strokeDasharray="5 5" />
      {data.map((p,i)=>{
        const x = xScale(p.confidence_before) + (Math.random()-0.5)*10;
        const y = yScaleInv(p.tier_reached) + (Math.random()-0.5)*8;
        const color = p.tier_reached<=1 ? "#7C9A7A" : p.tier_reached===2 ? "#C2B28A" : "#B8A0A0";
        return <circle key={p.attempt_id + "-" + i} cx={x} cy={y} r={5} fill={color} stroke="white" strokeWidth={1.2} opacity={0.9} style={{animation: `scatter-pop 420ms cubic-bezier(0.16,1,0.3,1) both`, animationDelay: `${i*35}ms`}} />
      })}
    </svg>
  );
}

export default function CalibrationPage(){
  const { data, isLoading: loading, error, refetch } = useCalibration();
  if(loading) return (
    <div className="space-y-6 max-w-[900px]">
      <div className="h-6 w-64 bg-line/60 rounded-full animate-pulse" />
      <div className="grid lg:grid-cols-[1.4fr_0.7fr] gap-6">
        <SkeletonScatter />
        <div className="space-y-4">
          <div className="rounded-[14px] border border-line bg-white p-5">
            <SkeletonBox className="h-5 w-32" />
            <SkeletonList rows={3} />
          </div>
          <SkeletonList rows={4} />
        </div>
      </div>
    </div>
  );
  if(error) return <div className="space-y-4 max-w-[900px]"><ApiErrorBanner error={(error as any).message || String(error)} onRetry={()=>refetch()} /></div>;
  if(!data) return <div className="mono text-sm text-ink-muted py-12 text-center">No data</div>;
  return (
    <div className="space-y-6 max-w-[900px]">
      <div className="animate-fade-in-up">
        <div className="mono text-[11px] tracking-[0.18em] uppercase text-ink-muted">Calibration tracker — knowing what you don&apos;t know</div>
        <h1 className="text-[26px] font-serif font-semibold leading-none mt-1">Confidence vs. Tier</h1>
        <p className="text-sm text-ink-muted mt-2 max-w-[70ch]">Scatter: <b className="text-ink">confidence_before (1–5)</b> vs. actual <b className="text-ink">tier_reached</b>. Over time this shows whether self-assessment is improving — a distinctly interview-relevant skill that no other tracker measures.</p>
      </div>
      <div className="grid lg:grid-cols-[1.4fr_0.7fr] gap-6">
        <div className="rounded-[14px] border border-line bg-white p-4 animate-fade-in-up stagger-1 hover-lift">
          <div className="mono text-[11px] tracking-widest uppercase text-ink-muted text-center">Each dot = one ascent</div>
          {data.points.length===0 ? <div className="mono text-xs text-ink-muted py-12 text-center border border-dashed border-line rounded-xl mt-3">No calibration data yet — log ascents with confidence 1–5.</div> : <div className="mt-3 animate-scale-in stagger-2" style={{animation: 'scale-in 500ms cubic-bezier(0.16,1,0.3,1) both'}}><Scatter data={data.points} /></div>}
          <div className="mt-3 flex gap-2 justify-center mono text-[11px]">
            <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#7C9A7A]"/> T0–1</span>
            <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#C2B28A]"/> T2</span>
            <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#B8A0A0]"/> T3–4</span>
          </div>
        </div>
        <div className="space-y-4">
          <div className="rounded-[14px] border border-line bg-white p-5 animate-fade-in-up stagger-2 hover-lift">
            <h3 className="text-sm font-semibold">Calibration signal</h3>
            <div className="mt-3 space-y-3 mono text-sm">
              <div className="flex justify-between border-b border-line pb-2"><span className="text-ink-muted">Correlation (confidence ↔ tier)</span><span className="font-medium">{data.correlation!=null ? data.correlation.toFixed(2) : "—"}</span></div>
              <div className="text-xs text-ink-muted leading-relaxed">Negative is good: higher confidence → lower tier. Ideal ≈ –0.4 to –0.7.</div>
              <div className="flex justify-between"><span className="text-ink-muted">Avg conf when T0–1</span><span className="font-medium">{data.avg_confidence_when_tier01 ?? "—"}</span></div>
              <div className="flex justify-between"><span className="text-ink-muted">Avg conf when T3–4</span><span className="font-medium">{data.avg_confidence_when_tier34 ?? "—"}</span></div>
            </div>
          </div>
          <div className="rounded-[14px] border border-line bg-white p-5 animate-fade-in-up stagger-3 hover-lift">
            <h3 className="text-sm font-semibold">Recent points</h3>
            <div className="mt-3 space-y-1.5 max-h-[300px] overflow-auto pr-1">
              {data.points.slice(0,12).map((p, idx)=>(
                <div key={p.attempt_id} className="flex items-center gap-2 rounded-xl border border-line bg-paper px-3 py-2 text-sm hover-lift animate-fade-in-up" style={{animationDelay: `${idx*40}ms`}}>
                  <span className="mono text-xs">C{p.confidence_before}</span>
                  <span className="text-ink-muted">→</span>
                  <span className={`mono text-xs px-2 py-0.5 rounded-full border tier-${p.tier_reached}`}>T{p.tier_reached}</span>
                  <span className="flex-1 truncate text-xs text-ink-muted">{p.problem_title}</span>
                  <span className="mono text-[11px] text-ink-muted">{p.outcome}</span>
                </div>
              ))}
              {data.points.length===0 && <div className="mono text-xs text-ink-muted text-center py-4">—</div>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
