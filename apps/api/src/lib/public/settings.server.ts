import "server-only";

import { prisma, type Prisma } from "@nextpress/db";
import {
  DEFAULT_POST_LISTING_MODE,
  normalizeAppearance,
  PostListingModeSchema,
  normalizePostsPerPage,
} from "@nextpress/shared";
import {
  effectiveDiscovery,
  readDiscoverySettings,
} from "@nextpress/shared/discovery-settings";
import {
  publicAnnouncementOf,
  readAnnouncementSettings,
} from "@nextpress/shared/homepage-settings";
import { readSiteDateTime } from "@nextpress/shared/site-date-time";

import { indexingPermittedByDeployment } from "../settings/discovery-settings.server";

import type { PublicSiteSettingsSchema } from "@nextpress/shared/api-contracts";
import type { z } from "zod";

type PublicSiteSettings = z.infer<typeof PublicSiteSettingsSchema>;

const publicSiteSettingsSelect = {
  websiteTemplate: true,
  templateSettings: true,
  colorMode: true,
  siteName: true,
  siteDescription: true,
  postListingMode: true,
  postsPerPage: true,
  timeZone: true,
  dateFormat: true,
  timeFormat: true,
  announcementSettings: true,
  discoverySettings: true,
} satisfies Prisma.SiteSettingsSelect;

export async function getPublicSiteSettings(): Promise<PublicSiteSettings> {
  const settings = await prisma.siteSettings.findUnique({
    where: { id: "default" },
    select: publicSiteSettingsSelect,
  });

  const postListingMode = PostListingModeSchema.safeParse(
    settings?.postListingMode,
  );

  return {
    dateTime: readSiteDateTime(settings),
    appearance: normalizeAppearance(
      settings && {
        websiteTemplate: settings.websiteTemplate,
        templateSettings: settings.templateSettings,
        colorMode: settings.colorMode,
      },
    ),
    siteName: settings?.siteName.trim() || "NextPress",
    siteDescription:
      settings?.siteDescription?.trim() ||
      "A publication powered by NextPress.",
    postListingMode: postListingMode.success
      ? postListingMode.data
      : DEFAULT_POST_LISTING_MODE,
    postsPerPage: normalizePostsPerPage(settings?.postsPerPage),
    // Shown on every page, so the settings payload carries the public view only.
    announcement: publicAnnouncementOf(
      readAnnouncementSettings(settings?.announcementSettings),
    ),
    discovery: effectiveDiscovery(
      readDiscoverySettings(settings?.discoverySettings),
      indexingPermittedByDeployment(),
    ),
  };
}
