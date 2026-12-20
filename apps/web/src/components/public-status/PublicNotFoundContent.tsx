import { EditorialArrow } from "@/components/public-ui/EditorialArrow";
import { LocaleLink, UiNav, UiText } from "@/lib/i18n/client";

import styles from "./PublicStatus.module.css";

/**
 * Not-found content with no data dependencies. It is the Base fallback and also the body
 * that a template shell wraps when the active template can be loaded.
 */
export function PublicNotFoundContent() {
  return (
    <main className={styles.page}>
      <section className={styles.content} aria-labelledby="not-found-title">
        <h1 className={styles.code} id="not-found-title">
          <span>4</span>
          <span className={styles.zero}>0</span>
          <span>4</span>
        </h1>
        <p className={styles.message}>
          <UiText id="errors.notFound" />
        </p>
        <p className={styles.description}>
          <UiText id="errors.missingPage" />
        </p>
        <UiNav
          className={styles.navigation}
          label="accessibility.recoveryNavigation"
        >
          <LocaleLink className={styles.link} href="/">
            <UiText id="navigation.backHome" />
            <EditorialArrow />
          </LocaleLink>
        </UiNav>
      </section>
    </main>
  );
}
