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

      // Measured from the viewport: offsetLeft depends on the offset parent, which is not yet the
      // container on the first measurement, and a later positioning change never triggers a re-measure.
      const origin = container.getBoundingClientRect();
      const segment = selected.getBoundingClientRect();

      container.style.setProperty(
        "--indicator-left",
        `${segment.left - origin.left - container.clientLeft}px`,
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
