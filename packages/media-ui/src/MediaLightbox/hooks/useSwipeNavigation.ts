import { useRef } from "react";

import type { PointerEvent } from "react";

/* Thresholds follow the Movie Explorer lightbox, which is tuned for phones. */
const minimumDistance = 50;
const horizontalDominance = 1.5;

type Gesture = { pointerId: number; x: number; y: number };

/**
 * Recognizes one-finger horizontal swipes on touch and pen input. The surface
 * uses `touch-action: pan-y`, so vertical movement stays native scrolling and
 * the browser cancels the gesture instead of reporting a swipe. A second
 * finger, a cancelled pointer, a tap or a mostly vertical movement never
 * navigates.
 */
export function useSwipeNavigation(onSwipe: (direction: 1 | -1) => void) {
  const gesture = useRef<Gesture | null>(null);

  function onPointerDown(event: PointerEvent<HTMLElement>) {
    gesture.current =
      event.pointerType !== "mouse" && event.isPrimary
        ? { pointerId: event.pointerId, x: event.clientX, y: event.clientY }
        : null;
  }

  function onPointerUp(event: PointerEvent<HTMLElement>) {
    const start = gesture.current;
    gesture.current = null;

    if (!start || start.pointerId !== event.pointerId) {
      return;
    }

    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;

    if (
      Math.abs(dx) > minimumDistance &&
      Math.abs(dx) > Math.abs(dy) * horizontalDominance
    ) {
      onSwipe(dx < 0 ? 1 : -1);
    }
  }

  function onPointerCancel() {
    gesture.current = null;
  }

  return { onPointerDown, onPointerUp, onPointerCancel };
}
