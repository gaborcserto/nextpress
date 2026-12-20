"use client";

import { useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { EditorHeaderContext } from "./EditorHeaderContext";

/**
 * Page-level actions belong to the global Admin header's second row, the same
 * slot the editors use. Outside the Admin shell there is no slot, so the
 * actions render inline.
 */
export function AdminHeaderActions({
  status,
  children,
}: {
  status?: ReactNode;
  children: ReactNode;
}) {
  const headerSlot = useContext(EditorHeaderContext);
  const actions = (
    <div className="admin-action-layout">
      {status && <div className="admin-action-status">{status}</div>}
      <div className="admin-action-controls">{children}</div>
    </div>
  );

  if (headerSlot === undefined) {
    return actions;
  }

  return headerSlot ? createPortal(actions, headerSlot) : null;
}
