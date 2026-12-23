import { NextPressWordmark } from "@nextpress/shared/brand";

import { MenuTree } from "@/components/public-shell/navigation/MenuTree";
import { SiteWordmark } from "@/components/public-shell/SiteWordmark";
import { LocaleLink as Link, UiNav, UiText } from "@/lib/i18n/client";

import styles from "./MinimalShell.module.css";

import type { ShellProps } from "../types";

// The footer: footer navigation, the wordmark, the copyright and the product credit.
export function MinimalShellFooter({
  siteName,
  footerMenu,
}: {
  siteName: string;
  footerMenu: NonNullable<ShellProps["menus"]>["footer"];
}) {
  return (
    <footer className={styles.footer}>
      <div className={styles.footerInner}>
        <div className={styles.footerTop}>
          {footerMenu.length > 0 ? (
            <UiNav label="accessibility.footerNavigation">
              <MenuTree items={footerMenu} />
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
  );
}
