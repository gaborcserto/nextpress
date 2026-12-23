import type { FocusEvent, KeyboardEvent, PointerEvent } from "react";

import type { TooltipMachine } from "./use-tooltip-machine";

type TooltipEvents = Omit<TooltipMachine, "phase">;

/** Hover, leave and touch handlers. Touch opens on press and closes on release, with the preview option. */
function pointerHandlers(
  enabled: boolean,
  touchPreview: boolean,
  machine: TooltipEvents,
) {
  const {
    pointerInside,
    dismissed,
    clearHoverTimer,
    scheduleClose,
    scheduleHover,
  } = machine;

  function handlePointerEnter(event: PointerEvent<HTMLElement>) {
    if (event.pointerType === "touch") {
      return;
    }

    pointerInside.current = true;

    if (!dismissed.current && enabled) {
      scheduleHover();
    }
  }

  function handlePointerLeave() {
    pointerInside.current = false;
    clearHoverTimer();

    if (!machine.focusInside.current) {
      scheduleClose();
    }
  }

  function handleTouchStart(event: PointerEvent<HTMLElement>) {
    if (event.pointerType === "touch" && enabled) {
      scheduleHover();
    }
  }

  function handleTouchEnd(event: PointerEvent<HTMLElement>) {
    if (event.pointerType === "touch") {
      clearHoverTimer();
      scheduleClose();
    }
  }

  return {
    onPointerEnter: handlePointerEnter,
    onPointerLeave: handlePointerLeave,
    onPointerDown: touchPreview ? handleTouchStart : undefined,
    onPointerUp: touchPreview ? handleTouchEnd : undefined,
    onPointerCancel: touchPreview ? handleTouchEnd : undefined,
  };
}

/** Focus and keyboard handlers. Focus opens at once; leaving the control closes unless the pointer is still in it. */
function focusHandlers(machine: TooltipEvents) {
  const {
    pointerInside,
    focusInside,
    dismissed,
    clearHoverTimer,
    showTooltip,
    hideTooltip,
    scheduleClose,
  } = machine;

  function handleFocus() {
    focusInside.current = true;
    clearHoverTimer();
    showTooltip();
  }

  function handleBlur(event: FocusEvent<HTMLElement>) {
    const nextTarget = event.relatedTarget;

    if (
      nextTarget instanceof Node &&
      event.currentTarget.contains(nextTarget)
    ) {
      return;
    }

    focusInside.current = false;

    if (!pointerInside.current) {
      scheduleClose();
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key !== "Escape") {
      return;
    }

    dismissed.current = true;
    clearHoverTimer();
    hideTooltip();
  }

  return {
    onFocusCapture: handleFocus,
    onBlurCapture: handleBlur,
    onKeyDown: handleKeyDown,
  };
}

/** Pointer, touch, focus and keyboard handlers that drive the tooltip's state machine. */
export function tooltipHandlers({
  enabled,
  touchPreview,
  machine,
}: {
  enabled: boolean;
  touchPreview: boolean;
  machine: TooltipMachine;
}) {
  return {
    ...pointerHandlers(enabled, touchPreview, machine),
    ...focusHandlers(machine),
  };
}
