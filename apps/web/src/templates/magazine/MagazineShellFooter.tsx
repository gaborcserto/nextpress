import { NextPressWordmark } from "@nextpress/shared/brand";
import { DISCOVERY_PATHS } from "@nextpress/shared/discovery-settings";
import { FaRss } from "react-icons/fa";

import { MenuTree } from "@/components/public-shell/navigation/MenuTree";
import { SiteWordmark } from "@/components/public-shell/SiteWordmark";
import { LocaleLink as Link, UiNav, UiText } from "@/lib/i18n/client";

import styles from "./MagazineShell.module.css";

import type { ShellProps } from "../types";

type Menus = NonNullable<ShellProps["menus"]>;

// Footer navigation, categories taken from the menus, the wordmark, and the product credit.
export function MagazineShellFooter({
  siteName,
  menus,
  rssLabel,
}: {
  siteName: string;
  menus: Menus;
  rssLabel: string | null;
}) {
  // Categories are the category entries of the real menus; the rest of the footer menu is navigation.
  const categories = [...menus.footer, ...menus.header].filter(({ href }) =>
    href?.startsWith("/categories/"),
  );
  const navigation = menus.footer.filter(
    ({ href }) => !href?.startsWith("/categories/"),
  );

  return (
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
          <div className={styles.legal}>
            <p>© {new Date().getFullYear()}</p>
            {rssLabel ? (
              <a
                className={styles.feedLink}
                href={DISCOVERY_PATHS.rss}
                title={rssLabel}
              >
                <FaRss aria-hidden="true" focusable="false" />
                <span className="visually-hidden">{rssLabel}</span>
              </a>
            ) : null}
          </div>
          <p className={styles.poweredBy}>
            <UiText id="footer.poweredBy" />{" "}
            <NextPressWordmark tone="inverse" className={styles.product} />
          </p>
        </div>
      </div>
    </footer>
  );
}
