import { DigestCopyButton } from "@/components/public-status/DigestCopyButton";
import { LocaleLink, UiText } from "@/lib/i18n/client";

import styles from "./MagazineError.module.css";

export function MagazineServerError({
  digest,
  onRetry,
}: {
  digest?: string;
  onRetry: () => void;
}) {
  return (
    <main className={styles.page}>
      <section className={styles.error} aria-labelledby="server-error-title">
        <p className={styles.code} aria-hidden="true">
          500
        </p>
        <div>
          <p className={styles.kicker}>
            <UiText id="errors.serverKicker" />
          </p>
          <h1 className={styles.title} id="server-error-title">
            <span>
              <UiText id="errors.serverTitleMagazine" />
            </span>
          </h1>
          <p className={styles.text}>
            <UiText id="errors.serverHelpMagazine" />
          </p>
          <div className={styles.actions}>
            <button className={styles.button} type="button" onClick={onRetry}>
              <UiText id="errors.retry" />
              <svg
                className={styles.icon}
                viewBox="0 0 16 16"
                aria-hidden="true"
                focusable="false"
              >
                <path d="M13.5 8A5.5 5.5 0 1 1 11.9 4.1M13.5 1.5v3h-3" />
              </svg>
            </button>
            <LocaleLink className={styles.secondary} href="/">
              <UiText id="errors.frontPage" />
            </LocaleLink>
          </div>
          {digest ? (
            <p className={styles.meta}>
              <UiText id="errors.referenceHelp" /> <code>{digest}</code>
              <DigestCopyButton className={styles.copy} digest={digest} />
            </p>
          ) : null}
        </div>
      </section>
    </main>
  );
}
