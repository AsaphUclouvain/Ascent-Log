"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Home, LogOut, Settings } from "lucide-react";
import { useAuth } from "@/components/layout/AuthProvider";
import { ROUTES } from "@/lib/routes";
import Logo, { LogoMark } from "@/components/ui/Logo";

// Manual entry lives under Problems ("+ Add problem"); Mastery map and
// Calibration share the Insights tab. The Toolbox is unfinished: its pages sit in
// app/(app)/_toolbox (a private folder, so Next serves no route) and it has no link here
// until it is ready (DECISIONS 53). Settings sits in the account menu, and in
// the drawer's footer on small screens (DECISIONS 61).
const links = [
  { href: ROUTES.app, label: "Logbook", match: [ROUTES.app] },
  { href: ROUTES.session, label: "Session", match: [ROUTES.session, ROUTES.walkthrough] },
  { href: ROUTES.redo, label: "Redo", match: [ROUTES.redo] },
  { href: ROUTES.problems, label: "Problems", match: [ROUTES.problems, ROUTES.manualEntry] },
  { href: ROUTES.patterns, label: "Insights", match: [ROUTES.patterns, ROUTES.calibration] },
];

function isActive(path: string, match: string[]) {
  return match.some((m) => path === m || path.startsWith(m + "/"));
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
      <header className="sticky top-0 z-40 bg-surface border-b border-line">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 h-[52px] flex items-center justify-between gap-4">
          <Link href={ROUTES.home} aria-label="Ascent Log home" className="flex items-center gap-3 shrink-0" onClick={() => setOpen(false)}>
            <span className="hidden sm:inline-flex"><Logo size={26} /></span>
            <span className="sm:hidden"><LogoMark size={26} /></span>
          </Link>

          {!user && (
            <div className="flex items-center gap-2">
              <Link href={ROUTES.login} className="px-3 py-1.5 rounded-full text-[13px] text-ink-muted hover:text-ink">Sign in</Link>
              <Link href={ROUTES.register} className="px-3 py-1.5 rounded-md text-[13px] bg-accent text-white hover:bg-accent-dark">Create account</Link>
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
            <AccountMenu who={who} email={user.email} onSignOut={() => void logout()} />
          </nav>
          )}

          {/* hamburger — visible only on small screens */}
          {user && (
          <button
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="mobile-sidebar"
            onClick={() => setOpen((v) => !v)}
            className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-full border border-line bg-surface hover:bg-paper transition"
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
            className="absolute inset-0 bg-black/30 backdrop-blur-[2px] animate-fade-backdrop"
          />
          {/* drawer */}
          <div
            id="mobile-sidebar"
            role="dialog"
            aria-modal="true"
            className="absolute right-0 top-0 h-full w-[300px] max-w-[82vw] bg-surface border-l border-line shadow-xl animate-slide-in-right flex flex-col"
          >
            <div className="h-[52px] flex items-center justify-between px-4 border-b border-line shrink-0">
              <LogoMark size={24} />
              <button
                aria-label="Close menu"
                onClick={() => setOpen(false)}
                className="w-9 h-9 rounded-full border border-line bg-surface hover:bg-paper inline-flex items-center justify-center transition"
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

            <div className="p-3 border-t border-line space-y-1">
              <Link
                href={ROUTES.settings}
                onClick={() => setOpen(false)}
                className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-[14px] transition ${
                  isActive(path, [ROUTES.settings]) ? "bg-paper text-ink font-semibold" : "hover:bg-paper text-ink-muted"
                }`}
              >
                <Settings className="w-4 h-4" aria-hidden /> Settings
              </Link>
              <Link href={ROUTES.home} onClick={() => setOpen(false)} className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-[14px] text-ink-muted hover:bg-paper transition">
                <Home className="w-4 h-4" aria-hidden /> Ascent Log home
              </Link>
            </div>
            <div className="p-4 border-t border-line space-y-3">
              <div className="mono text-[11px] text-ink-muted truncate">Signed in as <span className="text-ink">{who}</span></div>
              <button
                onClick={() => { setOpen(false); void logout(); }}
                className="w-full rounded-md border border-line bg-surface px-4 py-2 text-sm hover:bg-paper transition"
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

/** Desktop account button: a small menu with Settings, the homepage and Sign out. */
function AccountMenu({ who, email, onSignOut }: { who: string; email: string; onSignOut: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const path = usePathname();

  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const item = "flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] text-ink-muted hover:bg-paper hover:text-ink transition";
  return (
    <div ref={ref} className="relative ml-auto">
      <button
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className={`inline-flex items-center gap-2 pl-1 pr-3 py-1 rounded-full text-[13px] whitespace-nowrap transition ${
          open || path.startsWith(ROUTES.settings) ? "bg-paper text-ink" : "text-ink-muted hover:text-ink hover:bg-paper"
        }`}
      >
        <span className="w-7 h-7 rounded-full bg-paper border border-line text-ink font-semibold text-[12px] inline-flex items-center justify-center">
          {(who || "?").slice(0, 1).toUpperCase()}
        </span>
        Account
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-full mt-1.5 w-[240px] rounded-lg border border-line bg-surface p-1.5 shadow-lg animate-fade-in z-50">
          <div className="px-2.5 py-2">
            <div className="text-[13px] font-semibold text-ink truncate">{who}</div>
            {who !== email && <div className="text-[12px] text-ink-muted truncate">{email}</div>}
          </div>
          <div className="my-1 h-px bg-line" />
          <Link role="menuitem" href={ROUTES.settings} className={item}><Settings className="w-4 h-4" aria-hidden /> Settings</Link>
          <Link role="menuitem" href={ROUTES.home} className={item}><Home className="w-4 h-4" aria-hidden /> Ascent Log home</Link>
          <div className="my-1 h-px bg-line" />
          <button role="menuitem" onClick={onSignOut} className={item}><LogOut className="w-4 h-4" aria-hidden /> Sign out</button>
        </div>
      )}
    </div>
  );
}
