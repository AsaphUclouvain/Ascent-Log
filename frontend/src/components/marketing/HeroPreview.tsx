import TierBadge from "@/components/ui/TierBadge";
import { HERO_PREVIEW } from "@/config/marketing";

/** Concentric rings like the mastery map: inner scopes done, the active one part-filled. */
function Rings({ fills }: { fills: number[] }) {
  const step = 44 / fills.length;
  return (
    <svg viewBox="0 0 120 120" aria-hidden>
      {fills.map((done, i) => {
        const r = 14 + i * step;
        const c = 2 * Math.PI * r;
        return (
          <g key={r} transform="rotate(-90 60 60)">
            <circle cx="60" cy="60" r={r} fill="none" stroke="var(--track)" strokeWidth="6" />
            {done > 0 && (
              <circle cx="60" cy="60" r={r} fill="none" stroke="var(--accent)" strokeOpacity={done === 1 ? 0.45 : 1}
                strokeWidth="6" strokeLinecap="round" strokeDasharray={`${c * done} ${c}`} />
            )}
          </g>
        );
      })}
      <circle cx="60" cy="60" r="5" fill="var(--accent)" />
    </svg>
  );
}

/** The hero's picture of the app: a redo queue and one pattern's rings. Sample data. */
export default function HeroPreview() {
  const { queueTitle, rows, ring, rings } = HERO_PREVIEW;
  return (
    <figure className="mk-preview" aria-label="A sample redo queue and mastery rings">
      <div className="mk-card mk-preview-queue">
        <div className="mk-preview-head">
          <span className="flex items-center gap-3"><span className="mk-dots" aria-hidden><i /><i /><i /></span>{queueTitle}</span>
          <span className="mk-sample">sample</span>
        </div>
        <ul>
          {rows.map((r) => (
            <li key={r.title} className="mk-preview-row">
              <div className="min-w-0 flex-1">
                <div className="mk-preview-title">{r.title}</div>
                <div className="mk-preview-meta">{r.pattern} · last time: {r.last}</div>
              </div>
              <TierBadge tier={r.tier} size="xs" />
              <span className="mk-preview-due" data-now={r.dueNow}>{r.due}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="mk-card mk-preview-ring">
        <Rings fills={rings} />
        <div>
          <div className="mk-preview-meta">{ring.pattern}</div>
          <div className="mk-ring-count">{ring.mastered} of {ring.of}</div>
          <div className="mk-preview-meta">{ring.caption}</div>
        </div>
      </div>
    </figure>
  );
}
