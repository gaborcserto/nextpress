"use client";

import { useLayoutEffect, useRef } from "react";

export function useSegmentIndicator(active: string, enabled = true) {
  const segmentsRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const container = segmentsRef.current;

    if (!container || !enabled) {
      return;
    }

    const updateIndicator = () => {
      const selected = container.querySelector<HTMLElement>(
        '[aria-pressed="true"], [aria-current]',
      );

      if (!selected) {
        return;
      }

      container.style.setProperty(
        "--indicator-left",
        `${selected.offsetLeft}px`,
      );
      container.style.setProperty(
        "--indicator-width",
        `${selected.offsetWidth}px`,
      );
      container.dataset.indicatorReady = "true";
    };
    updateIndicator();

    if (typeof ResizeObserver === "undefined") {
      return;
    }

    const observer = new ResizeObserver(updateIndicator);
    observer.observe(container);
    Array.from(container.children).forEach((segment) =>
      observer.observe(segment),
    );

    return () => observer.disconnect();
  }, [active, enabled]);

  return segmentsRef;
}
