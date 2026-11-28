export const supportedLocales = ["en", "hu"] as const;

export type Locale = (typeof supportedLocales)[number];

export function isLocale(value: unknown): value is Locale {
  return supportedLocales.some((locale) => locale === value);
}

export function normalizeLocale(value: unknown): Locale {
  if (typeof value !== "string") {
    return "en";
  }

  const language = value.toLowerCase().split(/[-_]/)[0];

  return isLocale(language) ? language : "en";
}

export function interpolate(
  message: string,
  values: Readonly<Record<string, string | number>> = {},
): string {
  return message.replace(/\{([a-zA-Z][\w]*)\}/g, (placeholder, name: string) =>
    Object.hasOwn(values, name) ? String(values[name]) : placeholder,
  );
}

export function pluralCategory(
  locale: Locale,
  count: number,
): Intl.LDMLPluralRule {
  return new Intl.PluralRules(locale).select(count);
}
