import { interpolate, isLocale, type Locale } from "@nextpress/shared/i18n";

import english from "../../../locales/en.json";
import hungarian from "../../../locales/hu.json";

export type AdminLocale = Locale;
export type AdminMessageKey = keyof typeof english;

// The translator returned by useTranslations() for the full message catalogue.
export type AdminTranslate = (
  key: AdminMessageKey,
  values?: Readonly<Record<string, string | number>>,
) => string;
export type AdminNamespace = AdminMessageKey extends infer Key
  ? Key extends `${infer Namespace}.${string}`
    ? Namespace
    : never
  : never;
export type AdminNamespaceKey<Namespace extends AdminNamespace> =
  AdminMessageKey extends infer Key
    ? Key extends `${Namespace}.${infer Suffix}`
      ? Suffix
      : never
    : never;

const catalogs = { en: english, hu: hungarian } satisfies Record<
  AdminLocale,
  Record<AdminMessageKey, string>
>;

export function getAdminMessage(
  locale: unknown,
  key: AdminMessageKey,
  values?: Readonly<Record<string, string | number>>,
): string {
  const selectedLocale = isLocale(locale) ? locale : "en";
  const message = catalogs[selectedLocale][key] ?? english[key];

  return interpolate(message, values);
}

export function createAdminTranslations(
  locale: AdminLocale,
): (
  key: AdminMessageKey,
  values?: Readonly<Record<string, string | number>>,
) => string;
export function createAdminTranslations<Namespace extends AdminNamespace>(
  locale: AdminLocale,
  namespace: Namespace,
): (
  key: AdminNamespaceKey<Namespace>,
  values?: Readonly<Record<string, string | number>>,
) => string;
export function createAdminTranslations(
  locale: AdminLocale,
  namespace?: AdminNamespace,
) {
  return (key: string, values?: Readonly<Record<string, string | number>>) =>
    getAdminMessage(
      locale,
      (namespace ? `${namespace}.${key}` : key) as AdminMessageKey,
      values,
    );
}
