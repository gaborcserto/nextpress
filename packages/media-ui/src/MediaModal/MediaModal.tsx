"use client";

import { useModalDialog } from "./use-modal-dialog";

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
  const dialogRef = useModalDialog({ open, initialFocusRef });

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
