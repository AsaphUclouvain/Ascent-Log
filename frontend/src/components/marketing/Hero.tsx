import { HERO } from "@/config/marketing";
import AuthCta from "./AuthCta";
import HeroPreview from "./HeroPreview";

export default function Hero() {
  return (
    <section className="mk-hero" aria-labelledby="hero-title">
      <div className="mk-container mk-hero-grid">
        <div>
          <p className="mk-eyebrow">{HERO.eyebrow}</p>
          <h1 id="hero-title" className="mk-h1">
            {HERO.titleLead}
            <span className="mk-h1-follow">{HERO.titleFollow}</span>
          </h1>
          <p className="mk-lede">{HERO.lede}</p>
          <div className="mk-cta-row"><AuthCta variant="hero" /></div>
          <p className="mk-footnote">{HERO.footnote}</p>
        </div>
        <HeroPreview />
      </div>
    </section>
  );
}
