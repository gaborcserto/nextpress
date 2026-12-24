"use client";

import { useLocale, useTranslations } from "@/lib/i18n/client";
import { localizedHref } from "@/lib/i18n/routing";

import { GenericNotFoundPage } from "./GenericErrorPage";

/** Generic 404 for pages whose template provides no error component of its own. */
export function GenericNotFound() {
  const t = useTranslations();
  const locale = useLocale();

  return (
    <GenericNotFoundPage
      homeHref={localizedHref("/", locale)}
      copy={{
        label: t("errors.genericNotFoundLabel"),
        title: t("errors.notFound"),
        text: t("errors.genericNotFoundText"),
        frontPage: t("errors.genericFrontPage"),
        footer: t("errors.poweredBy"),
      }}
    />
  );
}
