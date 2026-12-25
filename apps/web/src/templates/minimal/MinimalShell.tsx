import { AnnouncementBar } from "@/components/public-shell/AnnouncementBar";
import { SkipLink } from "@/components/public-ui/SkipLink";

import styles from "./MinimalShell.module.css";
import { MinimalShellFooter } from "./MinimalShellFooter";
import { MinimalShellHeader } from "./MinimalShellHeader";

import type { ShellProps } from "../types";

const emptyMenus: NonNullable<ShellProps["menus"]> = {
  header: [],
  footer: [],
  sidebar: [],
};

// The Minimal frame: skip link, announcement, header, content and footer.
export function MinimalShell({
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
      <MinimalShellHeader siteName={siteName} headerMenu={menus.header} />
      <main id="main-content" className={styles.main} tabIndex={-1}>
        {children}
      </main>
      <MinimalShellFooter
        siteName={siteName}
        footerMenu={menus.footer}
        rssLabel={rssFooterLabel}
      />
    </div>
  );
}
