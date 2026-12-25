"use client";

import { useLocale, useTranslations } from "@/lib/i18n/client";
import { localizedHref } from "@/lib/i18n/routing";

import { GenericServerErrorPage } from "./GenericErrorPage";

/** Generic 500 for pages whose template provides no error component of its own. */
export function GenericServerError({
  digest,
  onRetry,
}: {
  digest?: string;
  onRetry: () => void;
}) {
  const t = useTranslations();
  const locale = useLocale();

  return (
    <GenericServerErrorPage
      homeHref={localizedHref("/", locale)}
      digest={digest}
      onRetry={onRetry}
      copy={{
        label: t("errors.serverLabel"),
        title: t("errors.genericServerTitle"),
        text: t("errors.genericServerText"),
        retry: t("errors.retry"),
        frontPage: t("errors.genericFrontPage"),
        reference: t("errors.reference"),
        copy: t("errors.copyReference"),
        copied: t("errors.copiedReference"),
        footer: t("footer.poweredBy"),
      }}
    />
  );
}
