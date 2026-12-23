import { useEffect, useState, type Dispatch, type SetStateAction } from "react";

import { _subscribeToast, type ToastPosition } from "@/ui/utils";

import { applyShowEvent, markExiting } from "./toast-state";
import { type ActiveToast } from "./ToastHost.types";

/** Keeps the visible toasts in sync with the toast bus, and dismisses each one after its timeout. */
export function useToastStream({
  placement,
  configPlacement,
  duration,
}: {
  placement: ToastPosition;
  configPlacement?: ToastPosition;
  duration: number;
}) {
  const [toasts, setToasts] = useState<ActiveToast[]>([]);

  // The subscription is rebuilt when these change, as it was before this hook was extracted.
  useEffect(
    () => connectToasts(setToasts, placement),
    [configPlacement, duration, placement],
  );

  return { toasts, setToasts };
}

function connectToasts(
  setToasts: Dispatch<SetStateAction<ActiveToast[]>>,
  placement: ToastPosition,
) {
  const timers = new Map<number, number>();

  const clearTimer = (id: number) => {
    const timer = timers.get(id);

    if (timer !== undefined) {
      window.clearTimeout(timer);
    }

    timers.delete(id);
  };

  const dismiss = (id: number) => {
    setToasts((current) => markExiting(current, id));
    clearTimer(id);
  };

  const unsubscribe = _subscribeToast((event) => {
    if (event.kind === "hide") {
      dismiss(event.id);

      return;
    }

    clearTimer(event.id);
    setToasts((current) => applyShowEvent(current, event, placement));

    if (event.timeout > 0) {
      timers.set(
        event.id,
        window.setTimeout(() => dismiss(event.id), event.timeout),
      );
    }
  });

  return () => {
    unsubscribe();
    timers.forEach((timer) => window.clearTimeout(timer));
  };
}
