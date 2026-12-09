import type { Metadata } from "next";
import "./globals.css";
import Nav from "@/components/ui/Nav";
import ScrollRestore from "@/components/layout/ScrollRestore";
import QueryProvider from "@/components/layout/QueryProvider";

export const metadata: Metadata = {
  title: "Ascent Log — LeetCode Practice Tracker",
  description: "Methodology-driven practice tracker. Tiered hint ladder, dual timers, redo by tier.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="paper min-h-screen">
        <QueryProvider>
          <ScrollRestore />
          <Nav />
          <main className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 page-enter">
            {children}
          </main>
          <footer className="max-w-[1200px] mx-auto px-6 py-8 text-center text-xs mono text-ink-muted border-t border-line mt-12 animate-fade-in stagger-5">
            <span className="tracking-wide">ASCENT LOG</span> — field journal, not leaderboard. No streaks. No guilt. Just deliberate practice.
          </footer>
        </QueryProvider>
      </body>
    </html>
  );
}
