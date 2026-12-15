import { Check } from "lucide-react";
import { PRICING } from "@/config/marketing";
import SectionHeading from "./SectionHeading";
import AuthCta from "./AuthCta";

/** The plans grid: one card per entry in PRICING.plans, centred however many there are. */
export default function Pricing() {
  return (
    <section id="pricing" className="mk-section mk-container" aria-labelledby="pricing-title">
      <div className="mk-pricing-head">
        <SectionHeading id="pricing-title" eyebrow={PRICING.eyebrow} title={PRICING.title} lede={PRICING.lede} />
      </div>
      <ul className="mk-plans">
        {PRICING.plans.map((p) => (
          <li key={p.name} className="mk-card mk-plan" data-highlight={!!p.highlight}>
            <div>
              <div className="mk-plan-name">{p.name}{p.highlight && <span className="mk-plan-tag">Available now</span>}</div>
              <p className="mk-muted mt-1">{p.blurb}</p>
            </div>
            <div className="mk-plan-price">{p.price}{p.period && <small> / {p.period}</small>}</div>
            <ul>
              {p.features.map((f) => <li key={f}><Check className="h-4 w-4" aria-hidden />{f}</li>)}
            </ul>
            <div className="mk-cta-row"><AuthCta variant="plan" /></div>
          </li>
        ))}
      </ul>
      <p className="mk-pricing-note">{PRICING.note}</p>
    </section>
  );
}
