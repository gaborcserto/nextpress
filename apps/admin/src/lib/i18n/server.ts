import "server-only";

import { cookies, headers } from "next/headers";

import { resolveAdminLocale } from "./locale";
import { createAdminTranslations } from "./messages";

import type { AdminNamespace } from "./messages";

export async function getAdminLocale() {
  const preference = (await cookies()).get("admin-locale")?.value;
  const languages = (await headers()).get("accept-language") ?? "";

  return resolveAdminLocale(preference, languages);
}

export async function getTranslations() {
  return createAdminTranslations(await getAdminLocale());
}

export async function getNamespaceTranslations<
  Namespace extends AdminNamespace,
>(namespace: Namespace) {
  return createAdminTranslations(await getAdminLocale(), namespace);
}
