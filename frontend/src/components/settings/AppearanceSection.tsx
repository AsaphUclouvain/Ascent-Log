"use client";
import { Monitor, Moon, Sun } from "lucide-react";
import { useThemeChoice } from "@/hooks/useThemeChoice";
import type { ThemeChoice } from "@/lib/theme";
import { SettingsRow, SettingsSection } from "./SettingsSection";

const OPTIONS: { value: ThemeChoice; label: string; Icon: typeof Sun }[] = [
  { value: "system", label: "System", Icon: Monitor },
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
];

export default function AppearanceSection() {
  const [choice, setChoice] = useThemeChoice();
  return (
    <SettingsSection id="appearance" title="Appearance">
      <SettingsRow label="Theme" help="System follows your device. Saved in this browser.">
        <div role="radiogroup" aria-label="Theme" className="inline-flex rounded-md border border-line-strong bg-paper p-0.5">
          {OPTIONS.map(({ value, label, Icon }) => {
            const on = choice === value;
            return (
              <button
                key={value}
                role="radio"
                aria-checked={on}
                onClick={() => setChoice(value)}
                className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-[13px] font-medium transition ${
                  on ? "bg-surface text-ink shadow-sm" : "text-ink-muted hover:text-ink"
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden />
                {label}
              </button>
            );
          })}
        </div>
      </SettingsRow>
    </SettingsSection>
  );
}
