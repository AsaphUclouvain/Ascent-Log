"use client";
import { useEffect, useState } from "react";
import AppearanceSection from "@/components/settings/AppearanceSection";
import AccountSection from "@/components/settings/AccountSection";
import DataSection from "@/components/settings/DataSection";
import ShortcutsSection from "@/components/settings/ShortcutsSection";
import DeleteAccountSection from "@/components/settings/DeleteAccountSection";

const SECTIONS = [
  { id: "appearance", label: "Appearance" },
  { id: "account", label: "Account" },
  { id: "data", label: "Your data" },
  { id: "shortcuts", label: "Shortcuts" },
  { id: "delete", label: "Delete account" },
];

/** The section nearest the top of the screen, for the side list. */
function useCurrentSection() {
  const [current, setCurrent] = useState(SECTIONS[0].id);
  useEffect(() => {
    const onScroll = () => {
      let id = SECTIONS[0].id;
      for (const s of SECTIONS) {
        const el = document.getElementById(s.id);
        if (el && el.getBoundingClientRect().top < 140) id = s.id;
      }
      // At the very bottom the last short sections can never reach the top.
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) id = SECTIONS[SECTIONS.length - 1].id;
      setCurrent(id);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return current;
}

export default function SettingsPage() {
  const current = useCurrentSection();
  return (
    <div className="mx-auto max-w-[960px]">
      <h1 className="text-[26px] font-bold leading-tight">Settings</h1>
      <div className="mt-6 lg:grid lg:grid-cols-[180px_minmax(0,1fr)] lg:gap-10">
        <nav aria-label="Settings sections" className="hidden lg:block">
          <ul className="sticky top-[76px] space-y-0.5">
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <a
                  href={`#${s.id}`}
                  aria-current={current === s.id ? "true" : undefined}
                  className={`block rounded-md px-3 py-1.5 text-[14px] transition ${
                    current === s.id ? "bg-surface text-ink font-medium shadow-sm" : "text-ink-muted hover:text-ink"
                  }`}
                >
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="min-w-0 space-y-8">
          <AppearanceSection />
          <AccountSection />
          <DataSection />
          <ShortcutsSection />
          <DeleteAccountSection />
        </div>
      </div>
    </div>
  );
}
