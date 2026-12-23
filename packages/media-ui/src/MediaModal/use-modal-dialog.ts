import { useLayoutEffect, useRef } from "react";

import type { RefObject } from "react";

/**
 * Opens the native dialog while `open` is true, locks document scroll and
 * returns focus to the opener when it closes. Effect cleanup gives nested
 * modals a reverse restore order.
 */
export function useModalDialog({
  open,
  initialFocusRef,
}: {
  open: boolean;
  initialFocusRef: RefObject<HTMLElement | null> | undefined;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;

    if (!open || !dialog) {
      return;
    }

    const opener = document.activeElement;
    const restoreDocumentScroll = lockDocumentScroll();

    dialog.showModal();
    initialFocusRef?.current?.focus();

    return () => {
      dialog.close();
      restoreDocumentScroll();

      if (opener instanceof HTMLElement && opener.isConnected) {
        opener.focus();
      }
    };
  }, [open, initialFocusRef]);

  return dialogRef;
}

/*
 * Reserving the scrollbar gutter only when one was present avoids shifting
 * the page.
 */
function lockDocumentScroll() {
  const root = document.documentElement;
  const { overflow, scrollbarGutter } = root.style;
  const hasScrollbar = window.innerWidth > root.clientWidth;

  root.style.overflow = "hidden";

  if (hasScrollbar) {
    root.style.scrollbarGutter = "stable";
  }

  return () => {
    root.style.overflow = overflow;
    root.style.scrollbarGutter = scrollbarGutter;
  };
}
