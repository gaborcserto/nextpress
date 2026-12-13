"use client";

import { useLayoutEffect, useRef } from "react";

import type { SyntheticEvent } from "react";

import type { MediaModalProps } from "./MediaModal.types";

/**
 * Controlled native modal dialog. `showModal()` provides the top layer,
 * background inertness and focus containment; this component adds the
 * controlled lifecycle, scroll lock and a focus return that survives the
 * dialog being unmounted while open.
 *
 * Content mounts only while open: closed markup stays stable for server
 * rendering, media is not requested early, and React cannot restore focus to
 * a control left inside the closed dialog after the opener regains it.
 */
export function MediaModal({
  open,
  onClose,
  dismissible = true,
  initialFocusRef,
  className,
  children,
  ...ariaAttributes
}: MediaModalProps) {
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

  // React propagates a nested dialog's `cancel` and `close` through the
  // component tree although the native events do not bubble.
  function handleCancel(event: SyntheticEvent<HTMLDialogElement>) {
    if (event.target !== event.currentTarget) {
      return;
    }

    event.preventDefault();

    if (dismissible) {
      onClose();
    }
  }

  // Browsers may close a modal without a cancelable `cancel` event, for
  // example after repeated Escape presses; keep the controlled state in sync.
  function handleNativeClose(event: SyntheticEvent<HTMLDialogElement>) {
    if (
      event.target !== event.currentTarget ||
      !open ||
      event.currentTarget.open
    ) {
      return;
    }

    if (dismissible) {
      onClose();
    } else {
      event.currentTarget.showModal();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className={className}
      {...ariaAttributes}
      onCancel={handleCancel}
      onClose={handleNativeClose}
    >
      {open && children}
    </dialog>
  );
}

/*
 * Nested modals restore in reverse order through effect cleanup. Reserving the
 * scrollbar gutter only when one was present avoids shifting the page.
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
