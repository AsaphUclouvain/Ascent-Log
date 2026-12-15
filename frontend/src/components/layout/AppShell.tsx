"use client";
import { usePathname } from "next/navigation";
import { ROUTES } from "@/lib/routes";

/**
 * Page frame. Most pages sit in a centered column; the session page is a
 * full-viewport workspace (edge-to-edge resizable panes, like LeetCode), so it
 * gets no max-width, no page padding and no footer. Used by app/(app)/layout.tsx
 * only; the marketing site has its own frame.
 */
export default function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const fullBleed = path === ROUTES.session || path?.startsWith(`${ROUTES.session}/`);

  if (fullBleed) {
    return <main className="page-enter">{children}</main>;
  }

  return (
    <main className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 page-enter">{children}</main>
  );
}
