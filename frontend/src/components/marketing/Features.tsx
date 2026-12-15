import { CalendarClock, Gauge, History, Link2, ListChecks, Map, PenTool, Repeat, type LucideIcon } from "lucide-react";
import { FEATURES, type IconName } from "@/config/marketing";
import SectionHeading from "./SectionHeading";

const ICONS: Record<IconName, LucideIcon> = {
  ladder: ListChecks, queue: Repeat, map: Map, sketch: PenTool, link: Link2, gauge: Gauge, calendar: CalendarClock, history: History,
};

export default function Features() {
  return (
    <section id="features" className="mk-band" aria-labelledby="features-title">
      <div className="mk-container mk-section">
        <SectionHeading id="features-title" eyebrow={FEATURES.eyebrow} title={FEATURES.title} />
        <ul className="mk-features">
          {FEATURES.items.map((f) => {
            const Icon = ICONS[f.icon];
            return (
              <li key={f.title} className="mk-feature">
                <span className="mk-feature-icon"><Icon className="h-5 w-5" aria-hidden /></span>
                <h3>{f.title}</h3>
                <p>{f.body}</p>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
