"use client";
import { useEffect, useState } from "react";
import { SettingsSection } from "./SettingsSection";

// Every shortcut the app handles today (MarkdownTextarea, CodeEditor,
// SketchDialog, the review page). Add a line here when you add one.
const GROUPS: { title: string; keys: [string[], string][] }[] = [
  {
    title: "Notes editor",
    keys: [
      [["Mod", "B"], "Bold"],
      [["Mod", "I"], "Italic"],
      [["Mod", "E"], "Inline code"],
      [["Mod", "K"], "Link"],
      [["Mod", "Shift", "X"], "Strikethrough"],
      [["Enter"], "Continue a list"],
    ],
  },
  { title: "Code editor", keys: [[["Tab"], "Insert a tab"]] },
  {
    title: "Sketch",
    keys: [
      [["Mod", "Z"], "Undo"],
      [["Mod", "Shift", "Z"], "Redo"],
      [["Delete"], "Remove what is selected"],
      [["Mod", "A"], "Select everything"],
      [["Mod", "C"], "Copy the selection"],
      [["Mod", "X"], "Cut the selection"],
      [["Mod", "V"], "Paste"],
      [["Mod", "D"], "Duplicate the selection"],
      [["←", "→", "↑", "↓"], "Move the selection (Shift: one grid step)"],
      [["]"], "Bring to front"],
      [["["], "Send to back"],
      [["Any key"], "Type into the selected shape, line or table cell"],
      [["Enter", "F2"], "Edit its value; Enter again finishes (in a table: next row)"],
      [["Shift"], "While dragging a line end: keep it flat, upright or 45°"],
      [["Mod"], "While dragging a line end: keep it off a nearby shape"],
      [["Esc"], "Cancel a line, deselect, then close"],
    ],
  },
  { title: "Problem review", keys: [[["→"], "Next problem in the redo queue"]] },
];

export default function ShortcutsSection() {
  // ⌘ on Apple devices, Ctrl elsewhere; Ctrl until mounted.
  const [mod, setMod] = useState("Ctrl");
  useEffect(() => {
    if (/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)) setMod("⌘");
  }, []);

  return (
    <SettingsSection id="shortcuts" title="Keyboard shortcuts">
      <div className="grid gap-x-8 gap-y-5 px-4 py-4 sm:px-5 sm:grid-cols-2">
        {GROUPS.map((g) => (
          <div key={g.title}>
            <h3 className="text-[12px] font-semibold uppercase tracking-wide text-ink-faint">{g.title}</h3>
            <dl className="mt-2 space-y-1.5">
              {g.keys.map(([combo, what]) => (
                <div key={what} className="flex items-center justify-between gap-4 text-[13px]">
                  <dt className="text-ink-muted">{what}</dt>
                  <dd className="flex shrink-0 gap-1">
                    {combo.map((k) => (
                      <kbd key={k} className="min-w-[24px] rounded border border-line-strong bg-paper px-1.5 py-0.5 text-center font-mono text-[11px] text-ink">
                        {k === "Mod" ? mod : k}
                      </kbd>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
    </SettingsSection>
  );
}
