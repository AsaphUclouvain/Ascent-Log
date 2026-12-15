import type { Metadata } from "next";
import "./globals.css";
import ScrollRestore from "@/components/layout/ScrollRestore";
import QueryProvider from "@/components/layout/QueryProvider";
import AuthProvider from "@/components/layout/AuthProvider";
import ThemeSync from "@/components/layout/ThemeSync";
import { THEME_BOOT_SCRIPT } from "@/lib/theme";
import { SITE } from "@/config/site";

export const metadata: Metadata = {
  title: { default: SITE.name, template: `%s · ${SITE.name}` },
  description: SITE.description,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // suppressHydrationWarning: the boot script may add the `dark` class before React hydrates.
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body className="paper min-h-screen">
        <ThemeSync />
        <QueryProvider>
          <ScrollRestore />
          {/* The two route groups draw their own frames: app/(app)/layout.tsx and app/(marketing)/layout.tsx. */}
          <AuthProvider>{children}</AuthProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
