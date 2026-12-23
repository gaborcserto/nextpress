type TooltipSide = "top" | "bottom";

export type TooltipPosition = {
  left: number;
  top: number;
  side: TooltipSide;
  arrowLeft: number;
};

type Box = {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
};

const viewportPadding = 8;
const gap = 7;

/**
 * Places the tooltip centred on its trigger, kept inside the viewport horizontally and above the trigger
 * unless only the space below fits. The arrow tracks the trigger centre even when the bubble is clamped.
 */
export function computeTooltipPosition(
  trigger: Box,
  tooltip: { width: number; height: number },
  viewport: { width: number; height: number },
): TooltipPosition {
  const center = trigger.left + trigger.width / 2;
  const left = Math.max(
    viewportPadding + tooltip.width / 2,
    Math.min(center, viewport.width - viewportPadding - tooltip.width / 2),
  );
  const aboveTop = trigger.top - tooltip.height - gap;
  const belowTop = trigger.bottom + gap;
  const fitsAbove = aboveTop >= viewportPadding;
  const fitsBelow =
    belowTop + tooltip.height <= viewport.height - viewportPadding;
  const side: TooltipSide = fitsAbove || !fitsBelow ? "top" : "bottom";
  const top =
    side === "top"
      ? Math.max(viewportPadding, aboveTop)
      : Math.min(belowTop, viewport.height - tooltip.height - viewportPadding);

  const arrowLeft = Math.max(
    8,
    Math.min(center - (left - tooltip.width / 2), tooltip.width - 8),
  );

  return { left, top, side, arrowLeft };
}
