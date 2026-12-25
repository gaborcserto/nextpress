import { NextPressWordmark } from "@nextpress/shared/brand";
import { DISCOVERY_PATHS } from "@nextpress/shared/discovery-settings";
import { FaRss } from "react-icons/fa";

import { MenuTree } from "@/components/public-shell/navigation/MenuTree";
import { UiNav, UiText } from "@/lib/i18n/client";

import styles from "./MinimalShell.module.css";

import type { ShellProps } from "../types";

// One row: the site name and copyright on the left; navigation, the optional RSS icon and the product credit on the right.
export function MinimalShellFooter({
  siteName,
  footerMenu,
  rssLabel,
}: {
  siteName: string;
  footerMenu: NonNullable<ShellProps["menus"]>["footer"];
  rssLabel: string | null;
}) {
  return (
    <footer className={styles.footer}>
      <div className={styles.footerInner}>
        <p className={styles.legal}>
          {siteName} · © {new Date().getFullYear()}
        </p>
        <div className={styles.footerEnd}>
          {footerMenu.length > 0 ? (
            <UiNav label="accessibility.footerNavigation">
              <MenuTree items={footerMenu} />
            </UiNav>
          ) : null}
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
          <p className={styles.poweredBy}>
            <UiText id="footer.poweredBy" />{" "}
            <NextPressWordmark tone="page" className={styles.product} />
          </p>
        </div>
      </div>
    </footer>
  );
}
