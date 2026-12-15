import { CLOSING } from "@/config/marketing";
import AuthCta from "./AuthCta";

export default function ClosingCta() {
  return (
    <section className="mk-container" style={{ paddingTop: "var(--mk-space-2xl)" }} aria-labelledby="closing-title">
      <div className="mk-closing">
        <div>
          <h2 id="closing-title">{CLOSING.title}</h2>
          <p>{CLOSING.body}</p>
        </div>
        <div className="mk-cta-row" style={{ marginTop: 0 }}><AuthCta variant="closing" /></div>
      </div>
    </section>
  );
}
