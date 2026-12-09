"use client";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

const GLOBAL_KEY_PREFIX = "ascent.scroll:";

function keyFor(path: string) {
  return `${GLOBAL_KEY_PREFIX}${path}`;
}

export default function ScrollRestore() {
  const path = usePathname();
  const hasRestoredRef = useRef(false);
  const saveTimeoutRef = useRef<any>(null);

  // opt out of native restoration globally
  useEffect(() => {
    try {
      if ("scrollRestoration" in window.history) window.history.scrollRestoration = "manual";
    } catch {}
  }, []);

  // restore per-pathname after navigation/refresh — smooth keyframe
  // FIX #3: was double-scheduling (30ms + 200ms) causing jumpy double animation and clamping to wrong scrollHeight before data loaded.
  // Now single RAF after layout, plus ResizeObserver for late content.
  useEffect(() => {
    // fully skip session (it has its own per-problem scroll logic)
    if (path === "/session" || path.startsWith("/session")) return;
    const raw = (() => {
      try {
        return sessionStorage.getItem(keyFor(path)) ?? localStorage.getItem(keyFor(path));
      } catch { return null; }
    })();
    if (!raw) return;
    let y = 0;
    try {
      const parsed = JSON.parse(raw);
      y = typeof parsed.y === "number" ? parsed.y : Number(parsed) || 0;
      if (Number.isNaN(y)) y = Number(raw) || 0;
    } catch {
      y = Number(raw) || 0;
    }
    if (y <= 0) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      window.scrollTo(0, y);
      return;
    }
    let cancelled = false;
    const doRestore = () => {
      if (cancelled) return;
      const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const target = Math.min(y, max);
      const startY = window.scrollY;
      if (Math.abs(target - startY) < 4) return;
      const root = document.documentElement;
      root.classList.add("scroll-restoring");
      const bar = document.createElement("div");
      bar.className = "scroll-restore-bar";
      document.body.appendChild(bar);
      const duration = 360;
      const start = performance.now();
      const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
      const step = (now: number) => {
        if (cancelled) return;
        const p = Math.min((now - start) / duration, 1);
        window.scrollTo(0, startY + (target - startY) * ease(p));
        if (p < 1) requestAnimationFrame(step);
        else {
          root.classList.remove("scroll-restoring");
          bar.remove();
          window.scrollTo(0, target);
        }
      };
      requestAnimationFrame(step);
    };
    // restore immediately after paint — no 30/200ms artificial delays
    const raf = requestAnimationFrame(doRestore);
    // brief watch for late layout (fonts) — 400ms max, not 1200ms
    let ro: ResizeObserver | null = null;
    try {
      ro = new ResizeObserver(() => {
        if (Math.abs(window.scrollY - y) > 20) doRestore();
      });
      ro.observe(document.documentElement);
      setTimeout(() => ro?.disconnect(), 400);
    } catch {}
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf as any);
      ro?.disconnect();
    };
  }, [path]);

  // save scroll per-pathname — FIX #3: skip session entirely (was still saving for /session and polluting)
  useEffect(() => {
    if (path === "/session" || path.startsWith("/session")) return;
    let ticking = false;
    const save = () => {
      try {
        const y = window.scrollY;
        const payload = JSON.stringify({ y, t: Date.now() });
        sessionStorage.setItem(keyFor(path), payload);
        localStorage.setItem(keyFor(path), String(y));
      } catch {}
    };
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      setTimeout(() => {
        save();
        ticking = false;
      }, 140);
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
      saveTimeoutRef.current = setTimeout(save, 220);
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") save();
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onHide);
    window.addEventListener("beforeunload", save);
    return () => {
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onHide);
      window.removeEventListener("beforeunload", save);
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    };
  }, [path]);

  return null;
}
