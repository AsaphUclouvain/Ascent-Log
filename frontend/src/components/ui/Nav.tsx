"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/layout/AuthProvider";
import Logo, { LogoMark } from "@/components/ui/Logo";

// Manual entry lives under Problems ("+ Add problem"); Mastery map and
// Calibration share the Insights tab. The Toolbox is unfinished: its pages sit in
// app/_toolbox (a private folder, so Next serves no route) and it has no link here
// until it is ready (DECISIONS 53).
const links = [
  { href: "/", label: "Logbook", match: ["/"] },
  { href: "/session", label: "Session", match: ["/session", "/walkthrough"] },
  { href: "/redo", label: "Redo", match: ["/redo"] },
  { href: "/problems", label: "Problems", match: ["/problems", "/manual-entry"] },
  { href: "/patterns", label: "Insights", match: ["/patterns", "/calibration"] },
];

function isActive(path: string, match: string[]) {
  return match.some((m) => (m === "/" ? path === "/" : path === m || path.startsWith(m + "/")));
}

export default function Nav() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const { user, logout } = useAuth();
  const who = user?.display_name || user?.email || "";

  // lock body scroll when drawer open + close on Escape + close on resize to desktop
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    if (open) {
      document.body.style.overflow = "hidden";
      window.addEventListener("keydown", onKey);
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth >= 1024) setOpen(false);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  return (
    <>
      <header className="sticky top-0 z-40 bg-white border-b border-line">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 h-[52px] flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-3 shrink-0" onClick={() => setOpen(false)}>
            <span className="hidden sm:inline-flex"><Logo size={26} /></span>
            <span className="sm:hidden"><LogoMark size={26} /></span>
          </Link>

          {!user && (
            <div className="flex items-center gap-2">
              <Link href="/login" className="px-3 py-1.5 rounded-full text-[13px] text-ink-muted hover:text-ink">Sign in</Link>
              <Link href="/register" className="px-3 py-1.5 rounded-md text-[13px] bg-accent text-white hover:bg-accent-dark">Create account</Link>
            </div>
          )}

          {/* desktop — no horizontal scroll */}
          {user && (
          <nav className="hidden lg:flex items-center gap-0.5 flex-1 ml-4">
            {links.map((l) => {
              const active = isActive(path, l.match);
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  className={`relative px-3 h-[52px] inline-flex items-center text-[14px] whitespace-nowrap transition ${
                    active ? "text-ink font-semibold after:absolute after:left-3 after:right-3 after:bottom-0 after:h-[2px] after:bg-accent" : "text-ink-muted hover:text-ink"
                  }`}
                >
                  {l.label}
                </Link>
              );
            })}
            <button
              onClick={() => void logout()}
              title={`Signed in as ${user.email}`}
              className="ml-auto inline-flex items-center gap-2 pl-1 pr-3 py-1 rounded-full text-[13px] whitespace-nowrap text-ink-muted hover:text-ink hover:bg-paper transition"
            >
              <span className="w-7 h-7 rounded-full bg-paper border border-line text-ink font-semibold text-[12px] inline-flex items-center justify-center">{(who || "?").slice(0, 1).toUpperCase()}</span>
              Sign out
            </button>
          </nav>
          )}

          {/* hamburger — visible only on small screens */}
          {user && (
          <button
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="mobile-sidebar"
            onClick={() => setOpen((v) => !v)}
            className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-full border border-line bg-white hover:bg-paper transition"
          >
            <span className="sr-only">{open ? "Close" : "Menu"}</span>
            <div className="relative w-[16px] h-[12px]">
              <span
                className={`absolute left-0 right-0 h-[1.5px] bg-ink transition-all duration-200 ${open ? "top-[5px] rotate-45" : "top-0"}`}
              />
              <span
                className={`absolute left-0 right-0 top-[5px] h-[1.5px] bg-ink transition-opacity duration-150 ${open ? "opacity-0" : "opacity-100"}`}
              />
              <span
                className={`absolute left-0 right-0 h-[1.5px] bg-ink transition-all duration-200 ${open ? "top-[5px] -rotate-45" : "top-[10px]"}`}
              />
            </div>
          </button>
          )}
        </div>
      </header>

      {/* mobile sidebar + backdrop */}
      {open && user && (
        <div className="fixed inset-0 z-50 lg:hidden">
          {/* backdrop */}
          <button
            aria-label="Close menu"
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-ink/20 backdrop-blur-[2px] animate-fade-backdrop"
          />
          {/* drawer */}
          <div
            id="mobile-sidebar"
            role="dialog"
            aria-modal="true"
            className="absolute right-0 top-0 h-full w-[300px] max-w-[82vw] bg-white border-l border-line shadow-xl animate-slide-in-right flex flex-col"
          >
            <div className="h-[52px] flex items-center justify-between px-4 border-b border-line shrink-0">
              <LogoMark size={24} />
              <button
                aria-label="Close menu"
                onClick={() => setOpen(false)}
                className="w-9 h-9 rounded-full border border-line bg-white hover:bg-paper inline-flex items-center justify-center transition"
              >
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
                  <path d="M1 1L13 13M13 1L1 13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {links.map((l, i) => {
                const active = isActive(path, l.match);
                return (
                  <Link
                    key={l.href}
                    href={l.href}
                    onClick={() => setOpen(false)}
                    className={`flex items-center justify-between rounded-lg px-3 py-2.5 text-[14px] transition ${
                      active ? "bg-paper text-ink font-semibold" : "hover:bg-paper text-ink-muted"
                    }`}
                    style={{ animationDelay: `${i * 40}ms` }}
                  >
                    <span className="font-medium">{l.label}</span>
                    {active && <span className="w-1.5 h-1.5 rounded-full bg-accent" />}
                  </Link>
                );
              })}
            </nav>

            <div className="p-4 border-t border-line space-y-3">
              <div className="mono text-[11px] text-ink-muted truncate">Signed in as <span className="text-ink">{who}</span></div>
              <button
                onClick={() => { setOpen(false); void logout(); }}
                className="w-full rounded-md border border-line bg-white px-4 py-2 text-sm hover:bg-paper transition"
              >
                Sign out
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
