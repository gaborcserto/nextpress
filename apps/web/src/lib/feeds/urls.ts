import { localizedHref } from "@/lib/i18n/routing";

/** Feeds and the sitemap list the default-locale canonical address of each page only. */
const canonicalLocale = "en";

/** Absolute canonical URL for a site path, built from the trusted site origin only. */
export function canonicalUrl(origin: URL, path: string): string {
  return new URL(localizedHref(path, canonicalLocale), origin).href;
}
