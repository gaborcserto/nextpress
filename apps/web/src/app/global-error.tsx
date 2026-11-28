"use client";

import { useSyncExternalStore } from "react";

import { LocaleProvider } from "@/lib/i18n/client";
import { isLocale } from "@/lib/i18n/messages";
import { pathLocale } from "@/lib/i18n/routing";
import { publicSkinId, resolvePublicSkin, resolveColorMode } from "@/lib/skin";

import PublicError from "./error";
import "./globals.css";
import "./skins/default.css";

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
  const skin = resolvePublicSkin(publicSkinId);
  const locale = useSyncExternalStore(
    subscribe,
    browserLocale,
    () => "en" as const,
  );

  return (
    <html
      lang={locale}
      data-skin={skin.id}
      data-color-mode={resolveColorMode(skin)}
    >
      <body>
        <LocaleProvider locale={locale}>
          <PublicError {...props} />
        </LocaleProvider>
      </body>
    </html>
  );
}
