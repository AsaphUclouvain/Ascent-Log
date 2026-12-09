import type { ReactNode } from "react";

/** Inline code in JSX text. Markdown's `code` spans use the same class. */
export default function InlineCode({ children }: { children: ReactNode }) {
  return <code className="inline-code">{children}</code>;
}
