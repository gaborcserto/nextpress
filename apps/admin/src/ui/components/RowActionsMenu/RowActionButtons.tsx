import { FaCopy, FaEdit, FaTrashAlt } from "react-icons/fa";

import styles from "./RowActionButtons.module.css";

import type { IconType } from "react-icons";

import type { RowAction } from "./RowActionsMenu";

const icons: Record<string, IconType | undefined> = {
  edit: FaEdit,
  duplicate: FaCopy,
  delete: FaTrashAlt,
};

export function RowActionButtons({
  label,
  actions,
}: {
  label: string;
  actions: readonly RowAction[];
}) {
  return (
    <div role="group" aria-label={label} className={styles.actions}>
      {actions.map((action) => {
        const Icon = icons[action.key];

        if (!Icon) {
          return null;
        }

        return (
          <button
            key={action.key}
            type="button"
            className={action.danger ? styles.danger : undefined}
            aria-label={action.label}
            title={action.disabledReason ?? action.label}
            disabled={action.disabled}
            onClick={action.onSelectAction}
          >
            <Icon aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}
