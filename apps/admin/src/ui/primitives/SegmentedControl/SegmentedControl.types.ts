import type { IconType } from "react-icons";

type SegmentedControlOption<Value extends string> = {
  value: Value;
  label: string;
  icon?: IconType;
  /** An option can be unavailable while its content does not exist yet; it stays visible with its reason elsewhere. */
  disabled?: boolean;
};

export type SegmentedControlProps<Value extends string> = {
  label: string;
  /** Visible label above the control, aligned like the labels of neighbouring fields. */
  caption?: string;
  value: Value;
  options: readonly SegmentedControlOption<Value>[];
  disabled?: boolean;
  onChangeAction: (value: Value) => void;
};
