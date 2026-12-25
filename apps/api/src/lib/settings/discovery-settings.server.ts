import "server-only";

import { prisma } from "@nextpress/db";
import {
  effectiveDiscovery,
  readDiscoverySettings,
  searchEngineIndexingPermitted,
  type DiscoverySettings,
  type PublicDiscovery,
} from "@nextpress/shared/discovery-settings";

// The singleton settings row; a local constant keeps this module free of the client module that site-settings loads.
const SITE_SETTINGS_ID = "default";

export async function readStoredDiscoverySettings(): Promise<DiscoverySettings> {
  const row = await prisma.siteSettings.findUnique({
    where: { id: SITE_SETTINGS_ID },
    select: { discoverySettings: true },
  });

  return readDiscoverySettings(row?.discoverySettings);
}

export function indexingPermittedByDeployment(): boolean {
  return searchEngineIndexingPermitted(process.env);
}

export async function readEffectiveDiscovery(): Promise<PublicDiscovery> {
  return effectiveDiscovery(
    await readStoredDiscoverySettings(),
    indexingPermittedByDeployment(),
  );
}
