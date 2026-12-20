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

import styles from "./MagazineShell.module.css";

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
}: ShellProps) {
  // Categories are the category entries of the real menus; the rest is navigation.
  const categories = [...menus.footer, ...menus.header].filter(({ href }) =>
    href?.startsWith("/categories/"),
  );
  const navigation = menus.footer.filter(
    ({ href }) => !href?.startsWith("/categories/"),
  );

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
        <div className={styles.masthead}>
          <Link className={styles.brand} href="/" title={siteName}>
            <SiteWordmark siteName={siteName} />
          </Link>
          <div className={styles.tools}>
            <HeaderSearch className={styles.search} />
            <VisitorControls />
          </div>
          <SiteNavigation>
            {menus.header.length > 0 ? (
              <MenuTree items={menus.header} dropdown />
            ) : null}
          </SiteNavigation>
        </div>
      </ScrollHeader>
      <main id="main-content" className={styles.main} tabIndex={-1}>
        {children}
      </main>
      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <div className={styles.footerTop}>
            {navigation.length > 0 || categories.length > 0 ? (
              <div className={styles.footerMenus}>
                {navigation.length > 0 ? (
                  <UiNav label="accessibility.footerNavigation">
                    <h2 className={styles.footerHeading}>
                      <UiText id="footer.navigation" />
                    </h2>
                    <MenuTree items={navigation} />
                  </UiNav>
                ) : null}
                {categories.length > 0 ? (
                  <nav aria-labelledby="footer-categories">
                    <h2 id="footer-categories" className={styles.footerHeading}>
                      <UiText id="footer.categories" />
                    </h2>
                    <MenuTree items={categories} />
                  </nav>
                ) : null}
              </div>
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
              <NextPressWordmark tone="inverse" className={styles.product} />
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
