import { useEffect } from "react";

import type { RefObject } from "react";

/**
 * Publishes the sticky header's height as `--admin-topbar-size` so content anchored below it
 * (scroll padding, toolbars, the live preview) keeps clear of it as the header wraps.
 */
export function useTopbarSize(headerRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const header = headerRef.current;

    if (!header || typeof ResizeObserver === "undefined") {
      return;
    }

    const rootStyle = document.documentElement.style;

    const updateHeaderSize = () => {
      const height = header.offsetHeight;
      rootStyle.setProperty("--admin-topbar-size", `${height}px`);
      header.toggleAttribute("data-tall", height > window.innerHeight * 0.4);
    };

    const observer = new ResizeObserver(updateHeaderSize);
    observer.observe(header);
    window.addEventListener("resize", updateHeaderSize);
    updateHeaderSize();

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateHeaderSize);
      rootStyle.removeProperty("--admin-topbar-size");
    };
  }, [headerRef]);
}
