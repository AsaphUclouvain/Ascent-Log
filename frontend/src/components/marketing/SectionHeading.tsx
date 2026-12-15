/** Eyebrow + heading (+ optional lede) used at the top of each marketing section. */
export default function SectionHeading({ eyebrow, title, lede, id }: { eyebrow: string; title: string; lede?: string; id?: string }) {
  return (
    <>
      <p className="mk-eyebrow">{eyebrow}</p>
      <h2 id={id} className="mk-h2">{title}</h2>
      {lede && <p className="mk-lede">{lede}</p>}
    </>
  );
}
