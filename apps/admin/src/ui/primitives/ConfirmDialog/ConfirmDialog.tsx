import {
  useId,
  useLayoutEffect,
  useRef,
  type MouseEvent,
  type ReactNode,
  type SyntheticEvent,
  type RefObject,
} from "react";
import { FaCheck, FaTimes, FaTrash } from "react-icons/fa";

import { useTranslations } from "@/lib/i18n/use-translations";
import { useModalDialog } from "@/ui/hooks/useModalDialog";
import { Alert } from "@/ui/primitives/Alert";
import { AdminAsyncButton, AdminButton } from "@/ui/primitives/Buttons";

import type { ConfirmDialogProps } from "./ConfirmDialog.types";

export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  cancelLabel,
  confirmColor = "primary",
  loading = false,
  error,
  disableClose = false,
  onConfirmAction,
  onCancelAction,
}: ConfirmDialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useModalDialog(open);
  const canDismiss = !disableClose && !loading;
  const { titleRef, actionsRef, handleCancel, handleBackdropClick } =
    useConfirmDialogControl({
      open,
      canDismiss,
      onCancelAction,
    });

  return (
    <dialog
      ref={dialogRef}
      className="admin-dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={children ? descriptionId : undefined}
      onCancel={handleCancel}
      onClick={handleBackdropClick}
    >
      {open && (
        <ConfirmDialogBody
          title={title}
          cancelLabel={cancelLabel}
          confirmLabel={confirmLabel}
          titleId={titleId}
          titleRef={titleRef}
          descriptionId={descriptionId}
          hasDescription={Boolean(children)}
          error={error}
          loading={loading}
          canDismiss={canDismiss}
          actionsRef={actionsRef}
          confirmColor={confirmColor}
          onDismissAction={handleCancel}
          onConfirmAction={onConfirmAction}
        >
          {children}
        </ConfirmDialogBody>
      )}
    </dialog>
  );
}

type ConfirmDialogBodyProps = {
  title: string | undefined;
  cancelLabel: string | undefined;
  confirmLabel: string | undefined;
  titleId: string;
  titleRef: RefObject<HTMLHeadingElement | null>;
  descriptionId: string;
  hasDescription: boolean;
  error: string | null | undefined;
  loading: boolean;
  canDismiss: boolean;
  actionsRef: RefObject<HTMLDivElement | null>;
  confirmColor: NonNullable<ConfirmDialogProps["confirmColor"]>;
  onDismissAction: () => void;
  onConfirmAction: ConfirmDialogProps["onConfirmAction"];
  children: ReactNode;
};

/** The open dialog: heading, description, pending and error messages, then the actions. */
function ConfirmDialogBody({
  title,
  cancelLabel,
  confirmLabel,
  titleId,
  titleRef,
  descriptionId,
  hasDescription,
  error,
  loading,
  canDismiss,
  actionsRef,
  confirmColor,
  onDismissAction,
  onConfirmAction,
  children,
}: ConfirmDialogBodyProps) {
  const translate = useTranslations();

  return (
    <>
      <h2
        id={titleId}
        ref={titleRef}
        tabIndex={-1}
        className="font-semibold text-lg"
      >
        {title ?? translate("general.confirmTitle")}
      </h2>
      {hasDescription && (
        <div id={descriptionId} className="mt-3 text-(--text-muted)">
          {children}
        </div>
      )}
      {error && <Alert message={error} status="error" className="mt-3" />}
      {loading && (
        <p role="status" className="mt-3">
          {translate("general.wait")}
        </p>
      )}
      <ConfirmDialogActions
        actionsRef={actionsRef}
        canDismiss={canDismiss}
        loading={loading}
        confirmColor={confirmColor}
        cancelLabel={cancelLabel ?? translate("general.actions.cancel")}
        confirmLabel={confirmLabel ?? translate("general.actions.confirm")}
        onDismissAction={onDismissAction}
        onConfirmAction={onConfirmAction}
      />
    </>
  );
}

/**
 * Dismissal and focus for the dialog. Focus moves to the first action when it opens, or to the
 * title while the dialog cannot be dismissed (loading or disableClose), so a pending action is
 * announced rather than skipped.
 */
function useConfirmDialogControl({
  open,
  canDismiss,
  onCancelAction,
}: {
  open: boolean;
  canDismiss: boolean;
  onCancelAction: () => void;
}) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open) {
      return;
    }

    if (!canDismiss) {
      titleRef.current?.focus();

      return;
    }

    actionsRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
  }, [open, canDismiss]);

  function dismiss() {
    if (canDismiss) {
      onCancelAction();
    }
  }

  return {
    titleRef,
    actionsRef,
    handleCancel: (event?: SyntheticEvent<HTMLDialogElement>) => {
      event?.preventDefault();
      dismiss();
    },
    handleBackdropClick: (event: MouseEvent<HTMLDialogElement>) => {
      if (isOutsideDialogBox(event)) {
        dismiss();
      }
    },
  };
}

function ConfirmDialogActions({
  actionsRef,
  canDismiss,
  loading,
  confirmColor,
  cancelLabel,
  confirmLabel,
  onDismissAction,
  onConfirmAction,
}: {
  actionsRef: RefObject<HTMLDivElement | null>;
  canDismiss: boolean;
  loading: boolean;
  confirmColor: NonNullable<ConfirmDialogProps["confirmColor"]>;
  cancelLabel: string;
  confirmLabel: string;
  onDismissAction: () => void;
  onConfirmAction: ConfirmDialogProps["onConfirmAction"];
}) {
  return (
    <div ref={actionsRef} className="mt-6 flex flex-wrap justify-end gap-2">
      <AdminButton
        variant="ghost"
        color="neutral"
        onClick={onDismissAction}
        disabled={!canDismiss}
      >
        <FaTimes aria-hidden="true" />
        {cancelLabel}
      </AdminButton>
      <AdminAsyncButton
        color={confirmColor}
        loading={loading}
        onClick={onConfirmAction}
        icon={confirmColor === "error" ? FaTrash : FaCheck}
      >
        {confirmLabel}
      </AdminAsyncButton>
    </div>
  );
}

// A click on the dialog element itself lands outside the box only on its backdrop.
function isOutsideDialogBox(event: MouseEvent<HTMLDialogElement>) {
  if (event.target !== event.currentTarget) {
    return false;
  }

  const { left, top, right, bottom } =
    event.currentTarget.getBoundingClientRect();

  return (
    event.clientX < left ||
    event.clientX > right ||
    event.clientY < top ||
    event.clientY > bottom
  );
}
