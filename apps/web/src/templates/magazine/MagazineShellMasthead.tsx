import { HeaderSearch } from "@/components/public-shell/HeaderSearch";
import { MenuTree } from "@/components/public-shell/navigation/MenuTree";
import { ScrollHeader } from "@/components/public-shell/ScrollHeader";
import { SiteNavigation } from "@/components/public-shell/SiteNavigation";
import { SiteWordmark } from "@/components/public-shell/SiteWordmark";
import { VisitorControls } from "@/components/public-shell/VisitorControls";
import { LocaleLink as Link } from "@/lib/i18n/client";

import styles from "./MagazineShell.module.css";

import type { ShellProps } from "../types";

// The centred masthead: wordmark and tools above a full-width navigation row.
export function MagazineShellMasthead({
  siteName,
  headerMenu,
}: {
  siteName: string;
  headerMenu: NonNullable<ShellProps["menus"]>["header"];
}) {
  return (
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
          {headerMenu.length > 0 ? (
            <MenuTree items={headerMenu} dropdown />
          ) : null}
        </SiteNavigation>
      </div>
    </ScrollHeader>
  );
}
