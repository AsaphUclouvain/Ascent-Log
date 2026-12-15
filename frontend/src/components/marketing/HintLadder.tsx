import TierBadge, { tierDesc } from "@/components/ui/TierBadge";
import { isGood } from "@/lib/mastery";
import { HOW } from "@/config/marketing";

const TIERS = [0, 1, 2, 3, 4];

/** The five tiers, from the app's own labels and mastery rule (lib/mastery.ts). */
export default function HintLadder() {
  return (
    <div className="mk-card mk-ladder">
      <div className="mk-ladder-title">{HOW.ladderTitle}</div>
      <div className="mk-ladder-bar" aria-hidden />
      <ol className="mk-ladder-steps">
        {TIERS.map((t) => (
          <li key={t} className="mk-ladder-step" data-counts={isGood("solved", t)}>
            <TierBadge tier={t} size="xs" />
            <span>{tierDesc(t)}</span>
          </li>
        ))}
      </ol>
      <p className="mk-ladder-note">{HOW.ladderNote}</p>
    </div>
  );
}
