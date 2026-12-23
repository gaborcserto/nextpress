import { cx } from "@/ui/utils/class-names";

import type { InputProps } from "./Input.types";

type InputStyle = Pick<
  InputProps,
  "variant" | "color" | "size" | "rounded" | "fullWidth" | "className"
>;

function sizeClassName(size: NonNullable<InputProps["size"]>) {
  switch (size) {
    case "xs":
      return "input-xs";
    case "sm":
      return "input-sm";
    case "lg":
      return "input-lg";
    case "xl":
      return "input-xl";
    default:
      return "";
  }
}

function roundedClassName(rounded: InputProps["rounded"]) {
  switch (rounded) {
    case undefined:
      return "rounded-[var(--radius-control)]";
    case "none":
      return "rounded-none";
    case "sm":
      return "rounded-sm";
    case "md":
      return "rounded-md";
    case "lg":
      return "rounded-lg";
    case "xl":
      return "rounded-xl";
    default:
      return "rounded-full";
  }
}

/** The input's base classes, with the padding that reserves room for its icons and buttons. */
export function inputClassName({
  style,
  hasLeadingIcon,
  hasTrailingControl,
}: {
  style: InputStyle;
  hasLeadingIcon: boolean;
  hasTrailingControl: boolean;
}) {
  const { variant = "solid", color, size = "md", rounded, fullWidth } = style;

  return cx(
    "input",
    "max-w-full",
    sizeClassName(size),
    color ? `input-${color}` : "",
    variant === "ghost" ? "input-ghost" : "",
    fullWidth ? "w-full" : "",
    roundedClassName(rounded),
    style.className,
    hasLeadingIcon && "admin-input-has-leading-icon",
    hasTrailingControl && "admin-input-has-trailing-icon",
  );
}
