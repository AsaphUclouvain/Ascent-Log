import { PROBLEM } from "@/config/marketing";

/** The problem Ascent Log answers, in one band. */
export default function Statement() {
  return (
    <section className="mk-band">
      <div className="mk-container mk-section mk-statement">
        <h2>{PROBLEM.title}</h2>
        <p>{PROBLEM.body}</p>
      </div>
    </section>
  );
}
