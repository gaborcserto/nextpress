import { useEffect, useState, type Dispatch, type SetStateAction } from "react";

import type { TooltipPhase } from "./tooltip-phase";

/** Disabling a tooltip closes it at once and cancels any pending hover. */
export function useTooltipEnabledSync({
  enabled,
  setPhase,
  clearHoverTimer,
  onOpenChange,
}: {
  enabled: boolean;
  setPhase: Dispatch<SetStateAction<TooltipPhase>>;
  clearHoverTimer: () => void;
  onOpenChange: ((open: boolean) => void) | undefined;
}) {
  const [previousEnabled, setPreviousEnabled] = useState(enabled);

  if (enabled !== previousEnabled) {
    setPreviousEnabled(enabled);

    if (!enabled) {
      setPhase("closed");
    }
  }

  useEffect(() => {
    if (!enabled) {
      clearHoverTimer();
      onOpenChange?.(false);
    }
  }, [clearHoverTimer, enabled, onOpenChange]);
}
