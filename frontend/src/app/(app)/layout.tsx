import Nav from "@/components/ui/Nav";
import AppShell from "@/components/layout/AppShell";

/** The app's frame: its nav and page column. Every page under app/(app) is the app. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Nav />
      <AppShell>{children}</AppShell>
    </>
  );
}
