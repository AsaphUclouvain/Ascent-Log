"use client";

import { useCallback, type MouseEvent } from "react";

/**
 * Click handler for a container holding code blocks: a click on a block's
 * Copy button copies that block's code. One delegated handler, so it works
 * for HTML that came out of the Markdown renderer too.
 */
export function useCopyCode() {
  return useCallback((e: MouseEvent<HTMLElement>) => {
    const button = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-copy-code]");
    if (!button) return;
    const code = button.closest(".code-block")?.querySelector("code")?.textContent ?? "";
    e.preventDefault();
    navigator.clipboard?.writeText(code).then(
      () => {
        button.textContent = "Copied";
        window.setTimeout(() => { button.textContent = "Copy"; }, 1200);
      },
      () => { button.textContent = "Copy failed"; },
    );
  }, []);
}
