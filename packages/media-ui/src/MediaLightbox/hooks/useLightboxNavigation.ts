import { useEffect, useRef } from "react";

import type { KeyboardEvent } from "react";

/**
 * Wraps arrow-key and button navigation around the collection and keeps keyboard focus inside the viewer
 * when its controls disappear (a shrinking collection, a retried error).
 */
export function useLightboxNavigation({
  position,
  total,
  onIndexChange,
  onRetry,
}: {
  position: number;
  total: number;
  onIndexChange: (index: number) => void;
  onRetry: ((index: number) => void) | undefined;
}) {
  const viewerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const viewer = viewerRef.current;

    if (viewer && !viewer.contains(document.activeElement)) {
      viewer.focus();
    }
  });

  function navigate(direction: 1 | -1) {
    if (total > 1) {
      onIndexChange((position + direction + total) % total);
    }
  }

  function focusViewer() {
    viewerRef.current?.focus();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const direction =
      event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;

    if (
      !direction ||
      event.defaultPrevented ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      editsText(event.target)
    ) {
      return;
    }

    event.preventDefault();
    navigate(direction);
  }

  // A retry keeps focus in the viewer while the image reloads.
  function retryImage() {
    focusViewer();
    onRetry?.(position);
  }

  return { viewerRef, navigate, retryImage, handleKeyDown };
}

/* Arrow keys move the caret in editable fields; leave them alone there. */
function editsText(target: EventTarget) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      target.matches("input, textarea, select, [role='textbox']"))
  );
}
