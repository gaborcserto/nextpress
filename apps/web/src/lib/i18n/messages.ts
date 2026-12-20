import { interpolate, pluralCategory } from "@nextpress/shared/i18n";

import english from "../../../locales/en.json";
import hungarian from "../../../locales/hu.json";

export type Locale = "en" | "hu";
export const defaultLocale = "en";
export type MessageCatalog = typeof english;
export type MessageKey = keyof MessageCatalog;
export type MessageNamespace = MessageKey extends `${infer Namespace}.${string}`
  ? Namespace
  : never;
export type NamespaceMessageKey<Namespace extends MessageNamespace> =
  MessageKey extends infer Key
    ? Key extends `${Namespace}.${infer Suffix}`
      ? Suffix
      : never
    : never;

export const en = english;
export const hu: MessageCatalog = hungarian;
export const messages = { en, hu };

export function isLocale(value: unknown): value is Locale {
  return value === "en" || value === "hu";
}

export function getMessages(locale: unknown = defaultLocale): MessageCatalog {
  return isLocale(locale) ? messages[locale] : en;
}

export function getMessage(locale: unknown, key: MessageKey): string {
  return getMessages(locale)[key] || en[key] || key;
}

export function createTranslations(
  locale: Locale,
): (
  key: MessageKey,
  values?: Readonly<Record<string, string | number>>,
) => string;
export function createTranslations<Namespace extends MessageNamespace>(
  locale: Locale,
  namespace: Namespace,
): (
  key: NamespaceMessageKey<Namespace>,
  values?: Readonly<Record<string, string | number>>,
) => string;
export function createTranslations(
  locale: Locale,
  namespace?: MessageNamespace,
) {
  return (key: string, values?: Readonly<Record<string, string | number>>) =>
    interpolate(
      getMessage(
        locale,
        (namespace ? `${namespace}.${key}` : key) as MessageKey,
      ),
      values,
    );
}

export function isColorMode(
  value: unknown,
): value is "light" | "dark" | "system" {
  return value === "light" || value === "dark" || value === "system";
}

/**
 * "1 story", "2 stories", "0 stories": the form follows the locale's plural rule. Hungarian uses one
 * form for every count, and its catalogue keeps both entries so the rule stays explicit.
 */
export function storyCountLabel(locale: Locale, count: number) {
  const text = createTranslations(locale);
  const format = new Intl.NumberFormat(locale);

  return text(
    pluralCategory(locale, count) === "one"
      ? "taxonomy.storyCountOne"
      : "taxonomy.storyCountMany",
    { count: format.format(count) },
  );
}

export function loadedMessage(locale: Locale, count: number, page: number) {
  const text = createTranslations(locale);
  const format = new Intl.NumberFormat(locale);

  return text(
    pluralCategory(locale, count) === "one"
      ? "posts.loadedOne"
      : "posts.loadedMany",
    { count: format.format(count), page: format.format(page) },
  );
}
