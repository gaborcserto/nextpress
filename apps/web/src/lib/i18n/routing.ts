import { isLocale } from "./messages";

import type { Locale } from "./messages";

export const localeHeader = "x-nextpress-locale";

export function pathLocale(pathname: string): Locale | undefined {
  const segment = pathname.split("/")[1];

  return isLocale(segment) ? segment : undefined;
}

export function stripLocalePrefix(pathname: string): string {
  const locale = pathLocale(pathname);

  if (!locale) {
    return pathname;
  }

  return pathname.slice(locale.length + 1) || "/";
}

export function isPublicPath(pathname: string): boolean {
  return (
    pathname === "/" ||
    /^\/(?!api(?:\/|$)|admin(?:\/|$)|auth(?:\/|$)|media(?:\/|$)|live-preview(?:\/|$))[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*\/?$/.test(
      pathname,
    )
  );
}

/** Localize only known public routes; preserve external, media and preview URLs. */
export function localizedHref(href: string, locale: Locale): string {
  const [pathname = "", suffix = ""] = href.split(/(?=[?#])(.+)/, 2);
  const publicPath = stripLocalePrefix(pathname);

  if (!isPublicPath(publicPath)) {
    return href;
  }

  const normalizedPath =
    publicPath === "/" ? "/" : publicPath.replace(/\/+$/, "");

  return `/${locale}${normalizedPath}${suffix}`;
}
