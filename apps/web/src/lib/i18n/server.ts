import "server-only";
import { headers } from "next/headers";

import { createTranslations, isLocale } from "./messages";
import { localeHeader } from "./routing";

import type { MessageNamespace } from "./messages";

export async function getLocale() {
  const requestHeaders = await headers();
  const locale = requestHeaders.get(localeHeader);

  return isLocale(locale) ? locale : "en";
}

export async function getTranslations() {
  return createTranslations(await getLocale());
}

export async function getNamespaceTranslations<
  Namespace extends MessageNamespace,
>(namespace: Namespace) {
  return createTranslations(await getLocale(), namespace);
}
