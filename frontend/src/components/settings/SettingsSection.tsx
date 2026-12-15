/** One Settings group: a titled panel whose rows are split by thin full-width lines. */
export function SettingsSection({
  id,
  title,
  description,
  tone = "default",
  children,
}: {
  id: string;
  title: string;
  description?: string;
  tone?: "default" | "danger";
  children: React.ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-20">
      <h2 id={`${id}-title`} className={`text-[15px] font-semibold ${tone === "danger" ? "text-danger" : "text-ink"}`}>
        {title}
      </h2>
      {description && <p className="mt-0.5 text-[13px] text-ink-muted">{description}</p>}
      <div
        className={`mt-3 rounded-lg border bg-surface divide-y ${
          tone === "danger" ? "border-red-200 divide-red-200" : "border-line divide-line"
        }`}
      >
        {children}
      </div>
    </section>
  );
}

/** A row: label and help on the left, the control on the right (stacked on phones). */
export function SettingsRow({
  label,
  help,
  children,
  stack = false,
}: {
  label: React.ReactNode;
  help?: React.ReactNode;
  children?: React.ReactNode;
  /** Put the control under the label at every width (forms). */
  stack?: boolean;
}) {
  return (
    <div className={`px-4 py-4 sm:px-5 flex flex-col gap-3 ${stack ? "" : "sm:flex-row sm:items-center sm:justify-between sm:gap-6"}`}>
      <div className="min-w-0">
        <div className="text-[14px] font-medium text-ink">{label}</div>
        {help && <div className="mt-0.5 text-[13px] text-ink-muted">{help}</div>}
      </div>
      {children && <div className={stack ? "" : "shrink-0"}>{children}</div>}
    </div>
  );
}

export const inputClass =
  "w-full rounded-md border border-line-strong bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-accent focus:ring-2 focus:ring-accent/20";
export const buttonClass =
  "inline-flex items-center justify-center gap-1.5 rounded-md border border-line-strong bg-surface px-3.5 py-2 text-[13px] font-medium text-ink hover:bg-paper disabled:opacity-40 disabled:hover:bg-surface transition";
export const primaryButtonClass =
  "inline-flex items-center justify-center gap-1.5 rounded-md bg-ink px-3.5 py-2 text-[13px] font-medium text-on-ink hover:opacity-90 disabled:opacity-40 transition";
export const dangerButtonClass =
  "inline-flex items-center justify-center gap-1.5 rounded-md bg-danger px-3.5 py-2 text-[13px] font-medium text-white hover:opacity-90 disabled:opacity-40 transition";

/** A one-line result under a control: saved, or what went wrong. */
export function FormNote({ note }: { note: { ok: boolean; text: string } | null }) {
  if (!note) return null;
  return (
    <p role={note.ok ? "status" : "alert"} className={`text-[13px] ${note.ok ? "text-success" : "text-danger"}`}>
      {note.text}
    </p>
  );
}
