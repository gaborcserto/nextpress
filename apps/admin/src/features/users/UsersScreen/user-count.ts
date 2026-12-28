import type { AdminTranslate } from "@/lib/i18n/messages";

// The locale's plural rule chooses the key, so English reads "1 user" and "2 users" and Hungarian uses one form.
export function formatUserCount(
  locale: string,
  translate: AdminTranslate,
  count: number,
) {
  const form =
    new Intl.PluralRules(locale).select(count) === "one"
      ? "users.countOne"
      : "users.countOther";

  return translate(form, { count });
}
