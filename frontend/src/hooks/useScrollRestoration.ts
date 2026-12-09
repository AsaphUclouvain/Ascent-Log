"use client";
import { useEffect, useRef } from "react";
import { scrollKeyFor, saveScrollFor } from "@/lib/sessionKeys";

/**
 * Keeps scroll position isolated per problem (switching problems must not
 * restore the previous problem's scroll) and restores it with a single
 * eased animation rather than the double-setTimeout hack the original page
 * relied on to outguess late layout shifts.
 */
export function useScrollRestoration(selectedId: number | null, hydrated: boolean, suspended: boolean) {
  const lastRestoredKeyRef = useRef<string | null>(null);
  const saveThrottleRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // manual scroll restoration — we own the timing, not the browser.
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      if ("scrollRestoration" in window.history) window.history.scrollRestoration = "manual";
    } catch {}
  }, []);

  // Restore once per problem, after hydration and once content has had a layout pass.
  useEffect(() => {
    if (!hydrated || suspended) return;
    const key = scrollKeyFor(selectedId);
    if (lastRestoredKeyRef.current === key) return;
    lastRestoredKeyRef.current = key;

    let y = 0;
    try {
      const raw = window.sessionStorage.getItem(key) ?? window.localStorage.getItem(key);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      y = typeof parsed?.y === "number" ? parsed.y : Number(raw) || 0;
    } catch {
      return;
    }
    if (!y || y <= 0) return;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      window.scrollTo(0, y);
      return;
    }

    let cancelled = false;
    const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const runAnimation = () => {
      if (cancelled) return;
      const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const target = Math.min(y, max);
      const startY = window.scrollY;
      if (Math.abs(target - startY) < 4) return;
      const duration = 360;
      const startTime = performance.now();
      const step = (now: number) => {
        if (cancelled) return;
        const p = Math.min((now - startTime) / duration, 1);
        window.scrollTo(0, startY + (target - startY) * ease(p));
        if (p < 1) requestAnimationFrame(step);
        else window.scrollTo(0, target);
      };
      requestAnimationFrame(step);
    };

    const raf = requestAnimationFrame(runAnimation);
    // Watch briefly for late layout shifts (fonts, async content) instead of
    // guessing a fixed delay; bail out after 400ms either way.
    let ro: ResizeObserver | null = null;
    try {
      ro = new ResizeObserver(() => {
        if (Math.abs(window.scrollY - y) > 20) runAnimation();
      });
      ro.observe(document.documentElement);
      setTimeout(() => ro?.disconnect(), 400);
    } catch {}
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      ro?.disconnect();
    };
  }, [hydrated, suspended, selectedId]);

  // Save scroll position continuously (throttled) + on visibility change / pagehide.
  useEffect(() => {
    if (!hydrated) return;
    const save = () => saveScrollFor(selectedId);
    const onScroll = () => {
      if (saveThrottleRef.current) return;
      saveThrottleRef.current = setTimeout(() => {
        save();
        saveThrottleRef.current = null;
      }, 200);
    };
    const onVisibility = () => document.visibilityState === "hidden" && save();
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", save);
    return () => {
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", save);
      if (saveThrottleRef.current) clearTimeout(saveThrottleRef.current);
    };
  }, [hydrated, selectedId]);

  // Flush on unload too, same as the draft.
  useEffect(() => {
    const flush = () => saveScrollFor(selectedId);
    window.addEventListener("beforeunload", flush);
    return () => window.removeEventListener("beforeunload", flush);
  }, [selectedId]);
}
