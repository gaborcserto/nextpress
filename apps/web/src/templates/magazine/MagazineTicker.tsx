"use client";

import { useState } from "react";

import { publicContentPath } from "@/lib/content/routes";
import { LocaleLink as Link, UiText } from "@/lib/i18n/client";

import styles from "./MagazineTicker.module.css";

type Headline = { slug: string; title: string };

/**
 * Manually selected headlines in a slow strip. The strip scrolls only while motion is allowed
 * (see the stylesheet), can be paused, and is announced once: the duplicate copy that makes the
 * loop seamless is hidden from assistive technology.
 */
export function MagazineTicker({ headlines }: { headlines: Headline[] }) {
  const [paused, setPaused] = useState(false);

  if (headlines.length === 0) {
    return null;
  }

  const list = (hidden: boolean) => (
    <ul className={styles.list} aria-hidden={hidden || undefined}>
      {headlines.map(({ slug, title }) => (
        <li key={`${hidden ? "copy" : "item"}-${slug}`} className={styles.item}>
          <Link
            className={styles.link}
            href={publicContentPath("POST", slug)}
            tabIndex={hidden ? -1 : undefined}
          >
            {title}
          </Link>
        </li>
      ))}
    </ul>
  );

  return (
    <section className={styles.ticker} aria-labelledby="headlines-ticker-title">
      <h2 id="headlines-ticker-title" className={styles.label}>
        <UiText id="home.ticker.label" />
      </h2>
      <div className={styles.viewport} data-paused={paused || undefined}>
        <div className={styles.track}>
          {list(false)}
          {list(true)}
        </div>
      </div>
      <button
        type="button"
        className={styles.toggle}
        aria-pressed={paused}
        onClick={() => setPaused((value) => !value)}
      >
        <UiText id={paused ? "home.ticker.resume" : "home.ticker.pause"} />
      </button>
    </section>
  );
}
