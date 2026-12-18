"use client";

import { FaEllipsisH } from "react-icons/fa";

import {
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
} from "@/ui/primitives/Dropdown";

export type RowAction = {
  key: string;
  label: string;
  onSelectAction: () => void;
  danger?: boolean;
  disabled?: boolean;
  /** Shown as a tooltip when the action is unavailable, so the reason is discoverable. */
  disabledReason?: string;
};

/** One ⋯ menu per table row replaces separate edit and delete buttons. */
export function RowActionsMenu({
  label,
  actions,
}: {
  label: string;
  actions: readonly RowAction[];
}) {
  return (
    <Dropdown align="end">
      <DropdownTrigger ariaLabel={label} className="admin-button-square">
        <FaEllipsisH aria-hidden="true" />
      </DropdownTrigger>
      <DropdownMenu aria-label={label}>
        {actions.map((action) => (
          <DropdownItem
            key={action.key}
            itemKey={action.key}
            color={action.danger ? "danger" : "default"}
            disabled={action.disabled}
            title={action.disabled ? action.disabledReason : undefined}
            onClick={action.onSelectAction}
          >
            {action.label}
          </DropdownItem>
        ))}
      </DropdownMenu>
    </Dropdown>
  );
}
