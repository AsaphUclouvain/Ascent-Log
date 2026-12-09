"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/layout/AuthProvider";

const links = [
  { href: "/", label: "Logbook" },
  { href: "/session", label: "Session" },
  { href: "/toolbox", label: "Toolbox" },
  { href: "/redo", label: "Redo Queue" },
  { href: "/problems", label: "Problems" },
  { href: "/manual-entry", label: "Manual Entry" },
  { href: "/patterns", label: "Mastery Map" },
  { href: "/calibration", label: "Calibration" },
];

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
      <header className="sticky top-0 z-40 backdrop-blur-md bg-paper/85 border-b border-line animate-slide-down">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 h-[56px] flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-3 hover-lift" onClick={() => setOpen(false)}>
            <div className="w-7 h-7 rounded-[6px] border border-line-strong bg-white flex items-center justify-center transition-transform">
              <span className="font-serif font-semibold text-[13px] tracking-tight">A</span>
            </div>
            <div className="hidden sm:block">
              <div className="font-serif font-semibold text-[17px] leading-none tracking-tight">Ascent Log</div>
              <div className="mono text-[10px] leading-none tracking-widest text-ink-muted uppercase">Field Journal — NC150</div>
            </div>
            <div className="sm:hidden font-serif font-semibold">Ascent</div>
          </Link>

          {!user && (
            <div className="flex items-center gap-2">
              <Link href="/login" className="px-3 py-1.5 rounded-full text-[13px] text-ink-muted hover:text-ink">Sign in</Link>
              <Link href="/register" className="px-3 py-1.5 rounded-full text-[13px] bg-ink text-white hover:bg-black">Create account</Link>
            </div>
          )}

          {/* desktop — no horizontal scroll */}
          {user && (
          <nav className="hidden lg:flex items-center gap-1">
            {links.map((l) => {
              const active = path === l.href || (l.href !== "/" && path.startsWith(l.href));
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  className={`px-2.5 sm:px-3 py-1.5 rounded-full text-[13px] whitespace-nowrap transition ${
                    active ? "bg-ink text-white" : "text-ink-muted hover:text-ink hover:bg-white border border-transparent hover:border-line"
                  }`}
                >
                  {l.label}
                </Link>
              );
            })}
            <button
              onClick={() => void logout()}
              title={`Signed in as ${user.email}`}
              className="ml-1 px-3 py-1.5 rounded-full text-[13px] whitespace-nowrap text-ink-muted border border-line bg-white hover:text-ink hover:bg-paper transition"
            >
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
            className="absolute right-0 top-0 h-full w-[300px] max-w-[82vw] bg-paper border-l border-line shadow-xl animate-slide-in-right flex flex-col"
          >
            <div className="h-[56px] flex items-center justify-between px-4 border-b border-line shrink-0">
              <div className="mono text-[11px] tracking-widest uppercase text-ink-muted">Navigate</div>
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
                const active = path === l.href || (l.href !== "/" && path.startsWith(l.href));
                return (
                  <Link
                    key={l.href}
                    href={l.href}
                    onClick={() => setOpen(false)}
                    className={`flex items-center justify-between rounded-xl px-3 py-3 text-[14px] transition animate-fade-in-up hover-lift ${
                      active ? "bg-ink text-white border border-ink" : "bg-white border border-line hover:bg-paper text-ink"
                    }`}
                    style={{ animationDelay: `${i * 40}ms` }}
                  >
                    <span className="font-medium">{l.label}</span>
                    <span className={`mono text-[11px] ${active ? "text-white/60" : "text-ink-muted"}`}>{active ? "●" : "→"}</span>
                  </Link>
                );
              })}
            </nav>

            <div className="p-4 border-t border-line bg-[#FDFBF7] space-y-3">
              <div className="mono text-[11px] text-ink-muted truncate">Signed in as <span className="text-ink">{who}</span></div>
              <button
                onClick={() => { setOpen(false); void logout(); }}
                className="w-full rounded-full border border-line bg-white px-4 py-2 text-sm hover:bg-paper transition"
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
