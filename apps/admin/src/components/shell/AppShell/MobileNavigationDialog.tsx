import { Sidebar } from "../Sidebar";

import type { RefObject } from "react";

import type { RoleName } from "@/lib/auth/roles";
import type { AdminTranslate } from "@/lib/i18n/messages";

type MobileNavigationDialogProps = {
  dialogRef: RefObject<HTMLDialogElement | null>;
  navigationOpen: boolean;
  isDesktop: boolean;
  role: RoleName | null;
  onClose: () => void;
  translate: AdminTranslate;
};

// The small-screen navigation: a modal dialog that closes on Escape or a backdrop click.
export function MobileNavigationDialog({
  dialogRef,
  navigationOpen,
  isDesktop,
  role,
  onClose,
  translate,
}: MobileNavigationDialogProps) {
  return (
    <dialog
      id="admin-mobile-navigation"
      className="admin-mobile-navigation"
      ref={dialogRef}
      aria-label={translate("general.adminNavigation")}
      aria-modal="true"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isDesktop) {
          onClose();
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      {navigationOpen && (
        <Sidebar
          role={role}
          collapsed={false}
          onItemClickAction={onClose}
          onCloseAction={onClose}
        />
      )}
    </dialog>
  );
}
