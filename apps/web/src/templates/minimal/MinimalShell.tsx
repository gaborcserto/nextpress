import { NextPressWordmark } from "@nextpress/shared/brand";

import { AnnouncementBar } from "@/components/public-shell/AnnouncementBar";
import { HeaderSearch } from "@/components/public-shell/HeaderSearch";
import { MenuTree } from "@/components/public-shell/navigation/MenuTree";
import { ScrollHeader } from "@/components/public-shell/ScrollHeader";
import { SiteNavigation } from "@/components/public-shell/SiteNavigation";
import { SiteWordmark } from "@/components/public-shell/SiteWordmark";
import { VisitorControls } from "@/components/public-shell/VisitorControls";
import { SkipLink } from "@/components/public-ui/SkipLink";
import { LocaleLink as Link, UiNav, UiText } from "@/lib/i18n/client";

import styles from "./MinimalShell.module.css";

import type { ShellProps } from "../types";

const emptyMenus: NonNullable<ShellProps["menus"]> = {
  header: [],
  footer: [],
  sidebar: [],
};

export function MinimalShell({
  children,
  siteName,
  menus = emptyMenus,
  announcement = null,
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
      <ScrollHeader className={styles.header}>
        <div className={styles.bar}>
          <Link className={styles.brand} href="/" title={siteName}>
            <SiteWordmark siteName={siteName} />
          </Link>
          <SiteNavigation>
            {menus.header.length > 0 ? (
              <MenuTree items={menus.header} dropdown />
            ) : null}
          </SiteNavigation>
          <div className={styles.tools}>
            <HeaderSearch />
            <VisitorControls />
          </div>
        </div>
      </ScrollHeader>
      <main id="main-content" className={styles.main} tabIndex={-1}>
        {children}
      </main>
      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <div className={styles.footerTop}>
            {menus.footer.length > 0 ? (
              <UiNav label="accessibility.footerNavigation">
                <MenuTree items={menus.footer} />
              </UiNav>
            ) : null}
            <Link className={styles.brand} href="/">
              <SiteWordmark siteName={siteName} />
            </Link>
          </div>
          <div className={styles.footerBottom}>
            <p>
              © {new Date().getFullYear()} {siteName}
            </p>
            <p className={styles.poweredBy}>
              <UiText id="footer.poweredBy" />{" "}
              <NextPressWordmark tone="page" className={styles.product} />
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
