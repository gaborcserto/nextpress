import { UiNav } from "@/lib/i18n/client";

import styles from "./archive-navigation.module.css";

import type { ReactNode, Ref } from "react";

// The labelled navigation landmark that wraps every archive pager.
export function ArchiveNavigation({
  navRef,
  tabIndex,
  children,
}: {
  navRef?: Ref<HTMLElement>;
  tabIndex?: number;
  children: ReactNode;
}) {
  return (
    <UiNav
      ref={navRef}
      tabIndex={tabIndex}
      className={styles.archiveNavigation}
      label="accessibility.postArchivePages"
    >
      {children}
    </UiNav>
  );
}
