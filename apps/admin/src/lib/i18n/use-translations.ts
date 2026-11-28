"use client";

import { useMemo } from "react";

import { useAdminLocale } from "./admin-locale";
import { createAdminTranslations } from "./messages";

import type { AdminMessageKey, AdminNamespace } from "./messages";

export function useTranslations(): (
  key: AdminMessageKey,
  values?: Readonly<Record<string, string | number>>,
) => string;
export function useTranslations<Namespace extends AdminNamespace>(
  namespace: Namespace,
): ReturnType<typeof createAdminTranslations<Namespace>>;
export function useTranslations(namespace?: AdminNamespace) {
  const locale = useAdminLocale();

  return useMemo(
    () =>
      namespace
        ? createAdminTranslations(locale, namespace)
        : createAdminTranslations(locale),
    [locale, namespace],
  );
}

export function useFormatter() {
  const locale = useAdminLocale();

  return {
    number: (value: number, options?: Intl.NumberFormatOptions) =>
      new Intl.NumberFormat(locale, options).format(value),
    date: (value: Date | number, options?: Intl.DateTimeFormatOptions) =>
      new Intl.DateTimeFormat(locale, options).format(value),
  };
}
