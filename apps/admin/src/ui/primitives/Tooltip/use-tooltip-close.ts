import { useCallback, type Dispatch, type SetStateAction } from "react";

import type { TooltipPhase } from "./tooltip-phase";

/**
 * Closing: leaving the trigger closes unless the pointer or focus is still inside it. `animate` lets the
 * bubble play its exit transition; Escape closes without waiting only through the same path.
 */
export function useTooltipClose({
  setPhase,
  onOpenChange,
  isHeld,
  clearDismissed,
}: {
  setPhase: Dispatch<SetStateAction<TooltipPhase>>;
  onOpenChange: ((open: boolean) => void) | undefined;
  isHeld: () => boolean;
  clearDismissed: () => void;
}) {
  const hideTooltip = useCallback(
    (animate = true) => {
      onOpenChange?.(false);
      setPhase((current) => {
        if (current === "closed") {
          return current;
        }

        return animate ? "closing" : "closed";
      });
    },
    [onOpenChange, setPhase],
  );

  const scheduleClose = useCallback(() => {
    if (isHeld()) {
      return;
    }

    clearDismissed();
    hideTooltip();
  }, [clearDismissed, hideTooltip, isHeld]);

  return { hideTooltip, scheduleClose };
}
