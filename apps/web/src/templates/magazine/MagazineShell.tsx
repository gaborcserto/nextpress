import { AnnouncementBar } from "@/components/public-shell/AnnouncementBar";
import { SkipLink } from "@/components/public-ui/SkipLink";

import styles from "./MagazineShell.module.css";
import { MagazineShellFooter } from "./MagazineShellFooter";
import { MagazineShellMasthead } from "./MagazineShellMasthead";

import type { ShellProps } from "../types";

const emptyMenus: NonNullable<ShellProps["menus"]> = {
  header: [],
  footer: [],
  sidebar: [],
};

/** Centred masthead: the wordmark sits above a full-width navigation row. */
export function MagazineShell({
  children,
  siteName,
  menus = emptyMenus,
  announcement = null,
  rssFooterLabel = null,
}: ShellProps) {
  return (
    <div className={styles.shell}>
      <SkipLink />
      <AnnouncementBar
        announcement={announcement}
        classes={{
          root: styles.announcement,
          text: styles.announcementText,
          link: styles.announcementLink,
          dismiss: styles.announcementDismiss,
        }}
      />
      <MagazineShellMasthead siteName={siteName} headerMenu={menus.header} />
      <main id="main-content" className={styles.main} tabIndex={-1}>
        {children}
      </main>
      <MagazineShellFooter
        siteName={siteName}
        menus={menus}
        rssLabel={rssFooterLabel}
      />
    </div>
  );
}
