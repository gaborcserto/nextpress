import type { ReactNode } from "react";

export type SectionProps = {
  title: string;
  desc?: string;
  headerAside?: ReactNode;
  children: ReactNode;
  className?: string;
  variant?: "soft" | "plain";
  /** Keeps the heading for assistive technology when a field already shows the same label. */
  titleHidden?: boolean;
  /** Editors that own their toolbar sit flush with the card edges. */
  bodyPadding?: "default" | "none";
};
