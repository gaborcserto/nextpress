import { DigestCopyButton } from "@/components/public-status/DigestCopyButton";
import { LocaleLink, UiText } from "@/lib/i18n/client";

import styles from "./MinimalError.module.css";

export function MinimalServerError({
  digest,
  onRetry,
}: {
  digest?: string;
  onRetry: () => void;
}) {
  return (
    <main className={styles.page}>
      <section className={styles.error} aria-labelledby="server-error-title">
        <p className={styles.label}>
          <b>500</b> <UiText id="errors.serverLabel" />
        </p>
        <h1 className={styles.title} id="server-error-title">
          <UiText id="errors.serverTitleMinimal" />
        </h1>
        <p className={styles.text}>
          <UiText id="errors.serverHelpMinimal" />
        </p>
        <div className={styles.actions}>
          <button className={styles.link} type="button" onClick={onRetry}>
            <UiText id="errors.retry" />
          </button>
          <LocaleLink className={styles.quiet} href="/">
            <UiText id="errors.backToFrontPage" />
          </LocaleLink>
        </div>
        {digest ? (
          <p className={styles.meta}>
            <UiText id="errors.reference" /> <code>{digest}</code>
            <DigestCopyButton className={styles.copy} digest={digest} />
          </p>
        ) : null}
      </section>
    </main>
  );
}
