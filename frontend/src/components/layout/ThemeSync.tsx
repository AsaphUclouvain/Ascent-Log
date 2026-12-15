"use client";
import { useEffect } from "react";
import { watchTheme } from "@/lib/theme";

/** Keeps the theme in step with the device setting and other tabs. Renders nothing. */
export default function ThemeSync() {
  useEffect(() => watchTheme(), []);
  return null;
}
