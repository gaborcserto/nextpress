import { prisma } from "@nextpress/db/src/client";
import {
  DiscoverySettingsSchema,
  effectiveDiscovery,
  publicOriginFrom,
  type DiscoverySettings,
} from "@nextpress/shared/discovery-settings";

import { bad, internalError, ok } from "@/lib/api";
import { withAuth } from "@/lib/auth/auth-server";
import {
  indexingPermittedByDeployment,
  readStoredDiscoverySettings,
} from "@/lib/settings/discovery-settings.server";
import { SITE_SETTINGS_ID } from "@/lib/settings/site-settings";

export const runtime = "nodejs";

/** The response carries the stored preferences, the deployment restriction and the effective state. */
async function discoveryResponse(settings: DiscoverySettings) {
  const permitted = indexingPermittedByDeployment();

  return {
    settings,
    deployment: { searchEngineIndexingPermitted: permitted },
    effective: effectiveDiscovery(settings, permitted),
    publicOrigin: publicOriginFrom(process.env),
  };
}

export const GET = withAuth(["ADMIN"], async () => {
  try {
    return ok(await discoveryResponse(await readStoredDiscoverySettings()));
  } catch (error) {
    return internalError(error);
  }
});

export const PUT = withAuth(
  ["ADMIN"],
  async (req) => {
    let body: unknown;

    try {
      body = await req.json();
    } catch {
      return bad("Invalid JSON");
    }

    const parsed = DiscoverySettingsSchema.safeParse(body);

    if (!parsed.success) {
      return bad("Invalid discovery payload");
    }

    try {
      await prisma.siteSettings.upsert({
        where: { id: SITE_SETTINGS_ID },
        create: { id: SITE_SETTINGS_ID, discoverySettings: parsed.data },
        update: { discoverySettings: parsed.data },
        select: { id: true },
      });

      return ok(await discoveryResponse(parsed.data));
    } catch (error) {
      return internalError(error);
    }
  },
  "settings",
);
