"use client";
import { useEffect, useRef } from "react";
import { useMarkPracticeDay } from "@/lib/queries";
import { localDateString } from "@/lib/dates";
import { userTimeZone } from "@/lib/activity";

/**
 * Counts today toward the streak once work has started on a problem (the session
 * timer is running). Trust-based: no minimum time, solved or not. One request per
 * day per page; the server ignores a second mark for the same day.
 */
export function usePracticeDay(working: boolean) {
  const { mutate } = useMarkPracticeDay();
  const markedOn = useRef<string | null>(null);

  useEffect(() => {
    if (!working) return;
    const today = localDateString();
    if (markedOn.current === today) return;
    markedOn.current = today;
    mutate(userTimeZone(), {
      // Try again on the next start if the request failed.
      onError: () => { markedOn.current = null; },
    });
  }, [working, mutate]);
}
