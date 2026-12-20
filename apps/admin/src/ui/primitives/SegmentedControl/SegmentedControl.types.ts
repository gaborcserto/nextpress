import type { IconType } from "react-icons";

export type SegmentedControlOption<Value extends string> = {
  value: Value;
  label: string;
  icon?: IconType;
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
