"use client";

import { useId, type ReactNode } from "react";

import { useTranslations } from "@/lib/i18n/use-translations";
import { useModalDialog } from "@/ui/hooks/useModalDialog";

import { AdminDialogHeader } from "./AdminDialogHeader";

export function AdminFormDialog({
  open,
  title,
  pending,
  onClose,
  className,
  children,
}: {
  open: boolean;
  title: string;
  pending: boolean;
  onClose: () => void;
  className?: string;
  children: ReactNode;
}) {
  const translate = useTranslations();
  const titleId = useId();
  const dialog = useModalDialog(open);

  return (
    <dialog
      ref={dialog}
      className={className ? `admin-dialog ${className}` : "admin-dialog"}
      aria-labelledby={titleId}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) {
          return;
        }

        event.preventDefault();

        if (!pending) {
          onClose();
        }
      }}
    >
      <AdminDialogHeader
        title={title}
        titleId={titleId}
        closeLabel={translate("general.closeDialog")}
        disabled={pending}
        onClose={onClose}
      />
      {children}
    </dialog>
  );
}
