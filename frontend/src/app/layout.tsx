import type { Metadata } from "next";
import "./globals.css";
import Nav from "@/components/ui/Nav";
import ScrollRestore from "@/components/layout/ScrollRestore";
import QueryProvider from "@/components/layout/QueryProvider";
import AuthProvider from "@/components/layout/AuthProvider";
import AppShell from "@/components/layout/AppShell";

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
          <AuthProvider>
            <Nav />
            <AppShell>{children}</AppShell>
          </AuthProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
