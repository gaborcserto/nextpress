import type { toLocalParts } from "./publication-date-format";

export type LocalParts = ReturnType<typeof toLocalParts>;

/** Narrow viewports show the calendar as a modal over the page instead of a popover. */
export function isNarrowScreen() {
  return (
    typeof window.matchMedia !== "function" ||
    window.matchMedia("(max-width: 48rem)").matches
  );
}
