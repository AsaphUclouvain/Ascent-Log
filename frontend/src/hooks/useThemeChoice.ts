"use client";
import { useCallback, useEffect, useState } from "react";
import { readThemeChoice, saveThemeChoice, watchTheme, type ThemeChoice } from "@/lib/theme";

/** The theme choice for Settings: what is saved, and a setter that saves and applies it. */
export function useThemeChoice(): [ThemeChoice | null, (c: ThemeChoice) => void] {
  // null until mounted: the server cannot know the browser's choice.
  const [choice, setChoice] = useState<ThemeChoice | null>(null);
  useEffect(() => {
    setChoice(readThemeChoice());
    return watchTheme(() => setChoice(readThemeChoice()));
  }, []);
  const set = useCallback((c: ThemeChoice) => {
    saveThemeChoice(c);
    setChoice(c);
  }, []);
  return [choice, set];
}
