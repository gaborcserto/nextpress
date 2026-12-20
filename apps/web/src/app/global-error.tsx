"use client";

import { useSyncExternalStore } from "react";

import { LocaleProvider } from "@/lib/i18n/client";
import { isLocale } from "@/lib/i18n/messages";
import { pathLocale } from "@/lib/i18n/routing";

import PublicError from "./error";
import "./globals.css";
import "../templates/minimal/minimal.tokens.css";

function subscribe() {
  return () => {};
}

function browserLocale() {
  const { pathname, search } = window.location;
  const previewLocale = new URLSearchParams(search).get("locale");

  return pathname === "/live-preview" && isLocale(previewLocale)
    ? previewLocale
    : (pathLocale(pathname) ?? "en");
}

export default function GlobalError(props: {
  error: unknown;
  retry: () => void;
}) {
  const locale = useSyncExternalStore(
    subscribe,
    browserLocale,
    () => "en" as const,
  );

  return (
    <html lang={locale} data-website-template="minimal" data-color-mode="light">
      <body>
        <LocaleProvider locale={locale}>
          <PublicError {...props} />
        </LocaleProvider>
      </body>
    </html>
  );
}
