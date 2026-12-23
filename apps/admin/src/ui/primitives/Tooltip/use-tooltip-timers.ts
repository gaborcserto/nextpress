import {
  useCallback,
  useEffect,
  useRef,
  type Dispatch,
  type SetStateAction,
} from "react";

import { tooltipAnimationDuration, type TooltipPhase } from "./tooltip-phase";

/** Hover and exit timers, and the phase transitions that the animations complete. */
export function useTooltipTimers({
  phase,
  setPhase,
}: {
  phase: TooltipPhase;
  setPhase: Dispatch<SetStateAction<TooltipPhase>>;
}) {
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearHoverTimer = useCallback(() => {
    if (hoverTimer.current) {
      clearTimeout(hoverTimer.current);
      hoverTimer.current = null;
    }
  }, []);

  const scheduleHoverTimer = useCallback(
    (show: () => void, delay: number) => {
      clearHoverTimer();
      hoverTimer.current = setTimeout(show, delay);
    },
    [clearHoverTimer],
  );

  const cancelCloseTimer = useCallback(() => {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  }, []);

  useEffect(() => {
    if (phase === "opening") {
      const frame = window.requestAnimationFrame(() => setPhase("open"));

      return () => window.cancelAnimationFrame(frame);
    }

    if (phase === "closing") {
      closeTimer.current = setTimeout(() => {
        closeTimer.current = null;
        setPhase("closed");
      }, tooltipAnimationDuration);

      return () => {
        if (closeTimer.current) {
          clearTimeout(closeTimer.current);
          closeTimer.current = null;
        }
      };
    }
  }, [phase, setPhase]);

  useEffect(
    () => () => {
      clearHoverTimer();

      if (closeTimer.current) {
        clearTimeout(closeTimer.current);
      }
    },
    [clearHoverTimer],
  );

  return { clearHoverTimer, scheduleHoverTimer, cancelCloseTimer };
}
