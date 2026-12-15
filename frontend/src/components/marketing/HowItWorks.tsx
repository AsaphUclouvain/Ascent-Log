import { HOW } from "@/config/marketing";
import SectionHeading from "./SectionHeading";
import HintLadder from "./HintLadder";

export default function HowItWorks() {
  return (
    <section id="how" className="mk-section mk-container" aria-labelledby="how-title">
      <SectionHeading id="how-title" eyebrow={HOW.eyebrow} title={HOW.title} />
      <ol className="mk-steps">
        {HOW.steps.map((s, i) => (
          <li key={s.title} className="mk-card mk-step">
            <span className="mk-step-num">{i + 1}</span>
            <h3>{s.title}</h3>
            <p>{s.body}</p>
          </li>
        ))}
      </ol>
      <HintLadder />
    </section>
  );
}
