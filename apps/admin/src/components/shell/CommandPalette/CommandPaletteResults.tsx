import Link from "next/link";
import { FaSearch } from "react-icons/fa";

import { useTranslations } from "@/lib/i18n/use-translations";

import styles from "./CommandPalette.module.css";

import type { IconType } from "react-icons";

import type { ContentMatch } from "./use-content-matches";

export type PaletteCommand = {
  href: string;
  label: string;
  Icon: IconType;
};

/** Navigation commands, then matching content; choosing any result closes the palette. */
export function CommandPaletteResults({
  resultsId,
  matches,
  contentMatches,
  onNavigateAction,
}: {
  resultsId: string;
  matches: PaletteCommand[];
  contentMatches: ContentMatch[];
  onNavigateAction: () => void;
}) {
  const translate = useTranslations();

  return (
    <>
      <div id={resultsId} className={styles.results}>
        <ul aria-label={translate("general.searchOrJumpResults")}>
          {matches.map(({ href, label, Icon }) => (
            <li key={href}>
              <Link
                href={href}
                className={styles.result}
                onClick={onNavigateAction}
              >
                <Icon aria-hidden="true" className={styles.resultIcon} />
                <span>{label}</span>
              </Link>
            </li>
          ))}
        </ul>
        {contentMatches.length > 0 && (
          <ContentMatchList
            matches={contentMatches}
            onNavigateAction={onNavigateAction}
          />
        )}
      </div>
      {matches.length === 0 && contentMatches.length === 0 && (
        <p role="status" className={styles.empty}>
          {translate("general.searchOrJumpNoResults")}
        </p>
      )}
    </>
  );
}

function ContentMatchList({
  matches,
  onNavigateAction,
}: {
  matches: ContentMatch[];
  onNavigateAction: () => void;
}) {
  const translate = useTranslations();

  return (
    <>
      <p className={styles.groupLabel}>
        {translate("general.searchOrJumpContent")}
      </p>
      <ul>
        {matches.map(({ href, label, typeLabel }) => (
          <li key={href}>
            <Link
              href={href}
              className={styles.result}
              onClick={onNavigateAction}
            >
              <FaSearch aria-hidden="true" className={styles.resultIcon} />
              <span>
                {label} <small className={styles.resultType}>{typeLabel}</small>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
