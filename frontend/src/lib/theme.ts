/**
 * Light / dark theme. The choice is kept per browser in localStorage (DECISIONS
 * D62), and applied as the `dark` class on <html>; globals.css swaps the colour
 * variables under `:root.dark`. "system" follows the device setting.
 */
export const THEME_CHOICES = ["system", "light", "dark"] as const;
export type ThemeChoice = (typeof THEME_CHOICES)[number];
export type Theme = "light" | "dark";

export const THEME_KEY = "ascent.theme.v1";
/** Fired on window when this tab changes the choice, so every listener updates. */
export const THEME_EVENT = "ascent-theme-change";

export function parseThemeChoice(raw: string | null | undefined): ThemeChoice {
  return raw === "light" || raw === "dark" ? raw : "system";
}

export function resolveTheme(choice: ThemeChoice, systemPrefersDark: boolean): Theme {
  if (choice === "system") return systemPrefersDark ? "dark" : "light";
  return choice;
}

const DARK_QUERY = "(prefers-color-scheme: dark)";

export function systemPrefersDark(): boolean {
  return typeof window !== "undefined" && !!window.matchMedia?.(DARK_QUERY).matches;
}

export function readThemeChoice(): ThemeChoice {
  try {
    return parseThemeChoice(window.localStorage.getItem(THEME_KEY));
  } catch {
    return "system";
  }
}

export function applyTheme(choice: ThemeChoice): void {
  document.documentElement.classList.toggle("dark", resolveTheme(choice, systemPrefersDark()) === "dark");
}

export function saveThemeChoice(choice: ThemeChoice): void {
  try {
    if (choice === "system") window.localStorage.removeItem(THEME_KEY);
    else window.localStorage.setItem(THEME_KEY, choice);
  } catch {
    /* private mode: the choice lasts for this page only */
  }
  applyTheme(choice);
  window.dispatchEvent(new Event(THEME_EVENT));
}

/** Watches the device setting and other tabs, and re-applies the theme. Returns the cleanup. */
export function watchTheme(onChange?: () => void): () => void {
  const update = () => {
    applyTheme(readThemeChoice());
    onChange?.();
  };
  const mq = window.matchMedia?.(DARK_QUERY);
  const onStorage = (e: StorageEvent) => e.key === THEME_KEY && update();
  mq?.addEventListener("change", update);
  window.addEventListener("storage", onStorage);
  window.addEventListener(THEME_EVENT, update);
  return () => {
    mq?.removeEventListener("change", update);
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(THEME_EVENT, update);
  };
}

/**
 * Runs in <head> before the page paints, so a dark page never flashes light.
 * It repeats parseThemeChoice + resolveTheme in plain ES5; keep them in step.
 */
export const THEME_BOOT_SCRIPT = `(function(){try{var c=localStorage.getItem("${THEME_KEY}");var d=c==="dark"||(c!=="light"&&window.matchMedia("${DARK_QUERY}").matches);if(d)document.documentElement.classList.add("dark")}catch(e){}})();`;
