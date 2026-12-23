"use client";

import { useEffect, useEffectEvent } from "react";

/**
 * While the mobile navigation is open, page content and footer are inert and
 * Escape closes the panel. Cleanup restores both on close or unmount.
 */
export function useNavigationOverlay({
  open,
  onEscape,
}: {
  open: boolean;
  onEscape: () => void;
}) {
  // The Escape handler reads the latest callback without re-running the inert effect each render.
  const closeOnEscape = useEffectEvent(onEscape);

  useEffect(() => {
    if (!open) {
      return;
    }

    const inertTargets = [
      document.getElementById("main-content"),
      document.querySelector("footer"),
    ].filter((node): node is HTMLElement => node instanceof HTMLElement);

    for (const node of inertTargets) {
      node.inert = true;
    }

    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        closeOnEscape();
      }
    }

    document.addEventListener("keydown", handleKey);

    return () => {
      document.removeEventListener("keydown", handleKey);

      for (const node of inertTargets) {
        node.inert = false;
      }
    };
  }, [open]);
}
