import { LocaleLink, UiText, useTranslations } from "@/lib/i18n/client";

import styles from "./MagazineError.module.css";

/** Magazine 404 from magazine-errors.html. It needs no site settings and no story lists. */
export function MagazineNotFound() {
  const t = useTranslations();

  return (
    <main className={styles.page}>
      <section className={styles.error} aria-labelledby="not-found-title">
        <p className={styles.code} aria-hidden="true">
          404
        </p>
        <div>
          <p className={styles.kicker}>
            <UiText id="errors.notFoundKicker" />
          </p>
          <h1 className={styles.title} id="not-found-title">
            <span>
              <UiText id="errors.notFoundTitleMagazine" />
            </span>
          </h1>
          <p className={styles.text}>
            <UiText id="errors.notFoundHelpMagazine" />
          </p>
          <form className={styles.search} role="search" action="/search">
            <label className="visually-hidden" htmlFor="not-found-search">
              <UiText id="errors.searchStories" />
            </label>
            <input
              id="not-found-search"
              name="q"
              type="search"
              placeholder={t("errors.searchStoriesPlaceholder")}
            />
            <button type="submit">
              <UiText id="errors.searchSubmit" />
            </button>
          </form>
          <div className={styles.actions}>
            <LocaleLink className={styles.button} href="/">
              <UiText id="errors.frontPage" />
              <svg
                className={styles.icon}
                viewBox="0 0 16 16"
                aria-hidden="true"
                focusable="false"
              >
                <path d="M1 8h12M8.5 3l5 5-5 5" />
              </svg>
            </LocaleLink>
            <LocaleLink className={styles.secondary} href="/posts">
              <UiText id="errors.allStories" />
            </LocaleLink>
          </div>
        </div>
      </section>
    </main>
  );
}
