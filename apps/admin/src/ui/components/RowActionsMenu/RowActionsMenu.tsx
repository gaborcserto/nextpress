export type RowAction = {
  key: string;
  label: string;
  onSelectAction: () => void;
  danger?: boolean;
  disabled?: boolean;
  /** Shown as a tooltip when the action is unavailable, so the reason is discoverable. */
  disabledReason?: string;
};
