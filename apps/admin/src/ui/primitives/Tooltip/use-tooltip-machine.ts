import { useCallback, useRef, useState } from "react";

import { type TooltipPhase } from "./tooltip-phase";
import { useTooltipClose } from "./use-tooltip-close";
import { useTooltipEnabledSync } from "./use-tooltip-enabled-sync";
import { useTooltipTimers } from "./use-tooltip-timers";

/**
 * The open/close state machine: a hover or focus opens after the delay; leaving closes with an exit
 * animation. Escape dismisses until the pointer or focus next leaves the trigger.
 */
export function useTooltipMachine({
  enabled,
  delayDuration,
  onOpenChange,
}: {
  enabled: boolean;
  delayDuration: number;
  onOpenChange: ((open: boolean) => void) | undefined;
}) {
  const pointerInside = useRef(false);
  const focusInside = useRef(false);
  const dismissed = useRef(false);
  const [phase, setPhase] = useState<TooltipPhase>("closed");
  const { clearHoverTimer, scheduleHoverTimer, cancelCloseTimer } =
    useTooltipTimers({
      phase,
      setPhase,
    });
  useTooltipEnabledSync({ enabled, setPhase, clearHoverTimer, onOpenChange });

  const showTooltip = useCallback(() => {
    if (!enabled || dismissed.current) {
      return;
    }

    cancelCloseTimer();

    onOpenChange?.(true);
    setPhase("opening");
  }, [cancelCloseTimer, enabled, onOpenChange]);

  // Read and reset from this hook so the ref writes stay with the state that owns them.
  const isHeld = useCallback(
    () => pointerInside.current || focusInside.current,
    [],
  );

  const clearDismissed = useCallback(() => {
    dismissed.current = false;
  }, []);

  const { hideTooltip, scheduleClose } = useTooltipClose({
    setPhase,
    onOpenChange,
    isHeld,
    clearDismissed,
  });

  const scheduleHover = useCallback(() => {
    scheduleHoverTimer(showTooltip, delayDuration);
  }, [delayDuration, scheduleHoverTimer, showTooltip]);

  return {
    phase,
    pointerInside,
    focusInside,
    dismissed,
    clearHoverTimer,
    showTooltip,
    hideTooltip,
    scheduleClose,
    scheduleHover,
  };
}

export type TooltipMachine = ReturnType<typeof useTooltipMachine>;
