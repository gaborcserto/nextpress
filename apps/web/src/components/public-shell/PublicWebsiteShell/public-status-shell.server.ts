import "server-only";

import { renderRequestId } from "@nextpress/shared/request-correlation";
import { writeServerLog } from "@nextpress/shared/server-logging";
import { headers } from "next/headers";

import { PublicApiError } from "@/lib/content/public-api.server";
import { getPublicSiteSettingsForLayout } from "@/lib/settings/public-site-settings.server";
import { resolveWebsiteAppearance } from "@/lib/website-appearance";

import { getNavigationForShell } from "./public-navigation.server";

/**
 * Shell for status pages (not found). Returns null when site settings cannot be read, so the
 * caller renders the template-independent Base content instead of a second failing page.
 */
export async function getPublicStatusShell() {
  try {
    const settings = await getPublicSiteSettingsForLayout();
    const navigation = await getNavigationForShell();

    const { views, websiteTemplate } = resolveWebsiteAppearance(
      settings.appearance,
    );

    return {
      siteName: settings.siteName,
      menus: navigation,
      views,
      websiteTemplate,
    };
  } catch (error) {
    writeServerLog("web", "public.status.base_fallback", {
      requestId: renderRequestId(await headers()),
      operation: "public.settings",
      code: error instanceof PublicApiError ? error.code : "unexpected",
    });

    return null;
  }
}
