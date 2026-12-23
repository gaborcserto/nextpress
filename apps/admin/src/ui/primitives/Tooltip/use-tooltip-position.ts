import { useCallback, useLayoutEffect, useState, type RefObject } from "react";

import {
  computeTooltipPosition,
  type TooltipPosition,
} from "./tooltip-position";

/** Positions the bubble while it is opening or open, and keeps it placed through resize and scroll. */
export function useTooltipPosition({
  phase,
  triggerRef,
  tooltipRef,
}: {
  phase: "closed" | "opening" | "open" | "closing";
  triggerRef: RefObject<HTMLElement | null>;
  tooltipRef: RefObject<HTMLDivElement | null>;
}) {
  const [position, setPosition] = useState<TooltipPosition | null>(null);

  const positionTooltip = useCallback(() => {
    const triggerBounds = triggerRef.current?.getBoundingClientRect();
    const tooltipElement = tooltipRef.current;

    if (!triggerBounds || !tooltipElement) {
      return;
    }

    setPosition(
      computeTooltipPosition(
        triggerBounds,
        tooltipElement.getBoundingClientRect(),
        { width: window.innerWidth, height: window.innerHeight },
      ),
    );
  }, [triggerRef, tooltipRef]);

  useLayoutEffect(() => {
    if (phase !== "opening" && phase !== "open") {
      return;
    }

    positionTooltip();
    window.addEventListener("resize", positionTooltip);
    window.addEventListener("scroll", positionTooltip, true);

    return () => {
      window.removeEventListener("resize", positionTooltip);
      window.removeEventListener("scroll", positionTooltip, true);
    };
  }, [phase, positionTooltip]);

  return position;
}
