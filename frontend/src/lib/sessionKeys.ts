export const SCROLL_KEY = "ascent.session.scroll.v1";

export function scrollKeyFor(problemId: number | null) {
  return `${SCROLL_KEY}:${problemId ?? "none"}`;
}

export function slugFromUrlSafe(url: string): string {
  return url.replace(/\/+$/, "").split("/").pop() || "";
}

export function fmt(totalSeconds: number) {
  const m = Math.floor(totalSeconds / 60).toString().padStart(2, "0");
  const s = (totalSeconds % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

/** Saves the current scroll position for a given problem (or the "no problem selected" list view). Pure — no React needed. */
export function saveScrollFor(problemId: number | null) {
  if (typeof window === "undefined") return;
  try {
    const k = scrollKeyFor(problemId);
    const payload = JSON.stringify({ y: window.scrollY, t: Date.now() });
    window.sessionStorage.setItem(k, payload);
    window.localStorage.setItem(k, String(window.scrollY));
  } catch {}
}

/** Removes every localStorage/sessionStorage key that belongs to per-problem scroll tracking. */
export function clearAllScrollKeys() {
  if (typeof window === "undefined") return;
  for (const storage of [window.sessionStorage, window.localStorage]) {
    try {
      for (let i = storage.length - 1; i >= 0; i--) {
        const k = storage.key(i);
        if (k && k.startsWith(SCROLL_KEY)) storage.removeItem(k);
      }
    } catch {}
  }
}
