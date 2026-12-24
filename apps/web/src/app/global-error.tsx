"use client";

import { useLayoutEffect } from "react";

import {
  GenericServerErrorPage,
  type GenericServerErrorCopy,
} from "@/templates/generic/GenericErrorPage";

import styles from "./global-error.module.css";

/*
 * Replaces the root layout when that layout fails, so it cannot use providers, the message
 * catalogue, theme JS or data. It renders the generic 500 with English copy, because the active
 * template and locale are unknown at this point.
 *
 * Next.js renders this component on the client after a root failure, and the <head> of a
 * client-rendered document never reaches the page. The saved colour choice is therefore applied
 * in a layout effect, which runs before the browser paints. With no saved choice, the page follows
 * the system preference through color-scheme and light-dark().
 */
const englishCopy: GenericServerErrorCopy = {
  label: "Server error",
  title: "Something went wrong",
  text: "An unexpected error happened on the server. Please try again in a moment.",
  retry: "Try again",
  frontPage: "Go to the front page",
  reference: "Reference",
  copy: "Copy",
  copied: "Copied",
  footer: "Powered by NextPress",
};

/** Mirrors the app's colour-mode cookie. "system", or no cookie, leaves the media query in charge. */
function applySavedColourScheme() {
  try {
    const match = document.cookie.match(
      /(?:^|; )np-color-mode=(light|dark)(?:;|$)/,
    );

    if (match) {
      document.documentElement.dataset.theme = match[1];

      return;
    }

    delete document.documentElement.dataset.theme;
  } catch {
    delete document.documentElement.dataset.theme;
  }
}

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const digest = error.digest;

  useLayoutEffect(() => {
    applySavedColourScheme();
  }, []);

  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="robots" content="noindex" />
        <title>Something went wrong</title>
      </head>
      <body className={styles.body}>
        <GenericServerErrorPage
          copy={englishCopy}
          homeHref="/"
          digest={digest}
          onRetry={reset}
        />
      </body>
    </html>
  );
}
