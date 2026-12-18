"use client";

import { MediaModal } from "@nextpress/media-ui/media-modal";
import { useId, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminDialogHeader } from "@/ui/primitives/AdminDialogHeader/AdminDialogHeader";

export function MediaDialog({
  title,
  children,
  onClose,
  dismissible = true,
  className,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  dismissible?: boolean;
  className?: string;
}) {
  const titleId = useId();
  const text = useTranslations("media");

  return createPortal(
    <MediaModal
      open
      onClose={onClose}
      dismissible={dismissible}
      aria-labelledby={titleId}
      className={`admin-dialog admin-media-dialog ${className ?? ""}`}
    >
      <AdminDialogHeader
        title={title}
        titleId={titleId}
        closeLabel={text("close")}
        disabled={!dismissible}
        onClose={onClose}
      />
      {children}
    </MediaModal>,
    document.body,
  );
}
