import { HONEST } from "@/config/marketing";
import SectionHeading from "./SectionHeading";

export default function Honest() {
  return (
    <section id="honest" className="mk-band" aria-labelledby="honest-title">
      <div className="mk-container mk-section mk-honest">
        <div><SectionHeading id="honest-title" eyebrow={HONEST.eyebrow} title={HONEST.title} /></div>
        <div className="mk-honest-body">
          {HONEST.paragraphs.map((p) => (
            <p key={p.text}>{p.lead && <strong>{p.lead}</strong>}{p.text}</p>
          ))}
        </div>
      </div>
    </section>
  );
}
