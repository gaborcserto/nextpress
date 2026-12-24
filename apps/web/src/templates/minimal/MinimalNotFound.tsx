import { LocaleLink, UiText, useTranslations } from "@/lib/i18n/client";

import styles from "./MinimalError.module.css";

/** Minimal 404 from minimal-errors.html. It needs no site settings and no post lists. */
export function MinimalNotFound() {
  const t = useTranslations();

  return (
    <main className={styles.page}>
      <section className={styles.error} aria-labelledby="not-found-title">
        <p className={styles.label}>
          <b>404</b> <UiText id="errors.notFound" />
        </p>
        <h1 className={styles.title} id="not-found-title">
          <UiText id="errors.notFoundTitleMinimal" />
        </h1>
        <p className={styles.text}>
          <UiText id="errors.notFoundHelpMinimal" />
        </p>
        <form className={styles.search} role="search" action="/search">
          <svg
            className={styles.searchIcon}
            viewBox="0 0 24 24"
            aria-hidden="true"
            focusable="false"
          >
            <circle cx="10.5" cy="10.5" r="6.5" />
            <path d="m16 16 5 5" />
          </svg>
          <label className="visually-hidden" htmlFor="not-found-search">
            <UiText id="errors.searchPosts" />
          </label>
          <input
            id="not-found-search"
            name="q"
            type="search"
            placeholder={t("errors.searchPostsPlaceholder")}
          />
          <button className={styles.searchButton} type="submit">
            <span className="visually-hidden">
              <UiText id="errors.searchSubmit" />
            </span>
            <svg
              className={styles.searchIcon}
              viewBox="0 0 24 24"
              aria-hidden="true"
              focusable="false"
            >
              <path d="M4 12h15m-6-6 6 6-6 6" />
            </svg>
          </button>
        </form>
        <div className={styles.actions}>
          <LocaleLink className={styles.link} href="/">
            <UiText id="errors.backToFrontPage" />
          </LocaleLink>
          <LocaleLink className={styles.quiet} href="/posts">
            <UiText id="errors.browseArchive" />
          </LocaleLink>
        </div>
      </section>
    </main>
  );
}
