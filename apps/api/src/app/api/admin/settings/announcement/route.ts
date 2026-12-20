import { prisma } from "@nextpress/db";
import { AnnouncementSettingsSchema } from "@nextpress/shared/homepage-settings";

import { bad, internalError, ok } from "@/lib/api";
import { withAuth } from "@/lib/auth/auth-server";
import { readStoredAnnouncementSettings } from "@/lib/settings/homepage-settings.server";
import { SITE_SETTINGS_ID } from "@/lib/settings/site-settings";

export const runtime = "nodejs";

export const GET = withAuth(["ADMIN"], async () => {
  try {
    return ok({ settings: await readStoredAnnouncementSettings() });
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

    const parsed = AnnouncementSettingsSchema.safeParse(body);

    if (!parsed.success) {
      return bad("Invalid announcement payload");
    }

    try {
      await prisma.siteSettings.upsert({
        where: { id: SITE_SETTINGS_ID },
        create: { id: SITE_SETTINGS_ID, announcementSettings: parsed.data },
        update: { announcementSettings: parsed.data },
        select: { id: true },
      });

      return ok({ settings: parsed.data });
    } catch (error) {
      return internalError(error);
    }
  },
  "settings",
);
