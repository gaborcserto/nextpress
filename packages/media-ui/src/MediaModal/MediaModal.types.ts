import type { ReactNode, RefObject } from "react";

/** A modal dialog needs exactly one accessible name source. */
export type MediaModalAccessibleName =
  | { "aria-label": string; "aria-labelledby"?: never }
  | { "aria-labelledby": string; "aria-label"?: never };

export type MediaModalProps = MediaModalAccessibleName & {
  open: boolean;
  onClose: () => void;
  /** When false, Escape and native close requests keep the dialog open. */
  dismissible?: boolean;
  /** Receives focus after opening; otherwise the browser's dialog focusing steps apply. */
  initialFocusRef?: RefObject<HTMLElement | null>;
  "aria-describedby"?: string;
  className?: string;
  children: ReactNode;
};
