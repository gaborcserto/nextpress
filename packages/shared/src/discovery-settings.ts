import { z } from "zod";

/** Public discovery endpoints. Admin and Web both link to them, so the paths are defined once. */
export const DISCOVERY_PATHS = {
  sitemap: "/sitemap.xml",
  robots: "/robots.txt",
  rss: "/rss.xml",
} as const;

export const RSS_POST_LIMITS = { min: 1, max: 100, default: 20 } as const;
export const RSS_CONTENT_MODES = ["summary", "full"] as const;
export const RssContentModeSchema = z.enum(RSS_CONTENT_MODES);
export type RssContentMode = z.infer<typeof RssContentModeSchema>;

/** Editable discovery settings. Stored as one JSON object; the write contract rejects unknown fields. */
export const DiscoverySettingsSchema = z.strictObject({
  searchEngineIndexing: z.boolean(),
  rssEnabled: z.boolean(),
  rssPostLimit: z
    .number()
    .int()
    .min(RSS_POST_LIMITS.min)
    .max(RSS_POST_LIMITS.max),
  rssContentMode: RssContentModeSchema,
  rssFooterIcon: z.boolean(),
});
export type DiscoverySettings = z.infer<typeof DiscoverySettingsSchema>;

export const DEFAULT_DISCOVERY_SETTINGS: DiscoverySettings = {
  searchEngineIndexing: true,
  rssEnabled: true,
  rssPostLimit: RSS_POST_LIMITS.default,
  rssContentMode: "summary",
  rssFooterIcon: false,
};

// Each field falls back on its own, so one corrupt value does not reset the others.
const StoredDiscoverySettingsSchema = z.object({
  searchEngineIndexing: z
    .boolean()
    .catch(DEFAULT_DISCOVERY_SETTINGS.searchEngineIndexing),
  rssEnabled: z.boolean().catch(DEFAULT_DISCOVERY_SETTINGS.rssEnabled),
  rssPostLimit: z
    .number()
    .int()
    .min(RSS_POST_LIMITS.min)
    .max(RSS_POST_LIMITS.max)
    .catch(DEFAULT_DISCOVERY_SETTINGS.rssPostLimit),
  rssContentMode: RssContentModeSchema.catch(
    DEFAULT_DISCOVERY_SETTINGS.rssContentMode,
  ),
  rssFooterIcon: z.boolean().catch(DEFAULT_DISCOVERY_SETTINGS.rssFooterIcon),
});

export function readDiscoverySettings(value: unknown): DiscoverySettings {
  const parsed = StoredDiscoverySettingsSchema.safeParse(value ?? {});

  return parsed.success ? parsed.data : DEFAULT_DISCOVERY_SETTINGS;
}

/** Deployment-level environment variable; a demo instance sets it to "disabled". */
export const SEARCH_INDEXING_ENV = "NEXTPRESS_SEARCH_INDEXING";

/**
 * Whether the deployment permits search engine indexing. Unset or "enabled" permits it. Any other
 * value restricts indexing, so a mistyped value fails closed rather than exposing a demo instance.
 */
export function searchEngineIndexingPermitted(
  env: Readonly<Record<string, string | undefined>>,
): boolean {
  const value = env[SEARCH_INDEXING_ENV]?.trim();

  return !value || value === "enabled";
}

/** What public clients may know: the effective state, never the stored preferences. */
export const PublicDiscoverySchema = z.strictObject({
  searchEngineIndexing: z.boolean(),
  rssFeed: z.boolean(),
  rssFooterLink: z.boolean(),
});
export type PublicDiscovery = z.infer<typeof PublicDiscoverySchema>;

/** The deployment restriction always overrides the editable setting. */
export function effectiveDiscovery(
  settings: DiscoverySettings,
  indexingPermitted: boolean,
): PublicDiscovery {
  return {
    searchEngineIndexing: indexingPermitted && settings.searchEngineIndexing,
    rssFeed: settings.rssEnabled,
    rssFooterLink: settings.rssEnabled && settings.rssFooterIcon,
  };
}

/** Canonical Web origin from SITE_URL, or null when unset or invalid, so Admin can show full URLs. */
export function publicOriginFrom(
  env: Readonly<Record<string, string | undefined>>,
): string | null {
  const configured = env.SITE_URL?.trim();

  if (!configured) {
    return null;
  }

  try {
    const origin = new URL(configured);

    if (
      !["http:", "https:"].includes(origin.protocol) ||
      origin.username ||
      origin.password ||
      origin.pathname !== "/" ||
      origin.search ||
      origin.hash
    ) {
      return null;
    }

    return origin.origin;
  } catch {
    return null;
  }
}

/** Admin view: stored preferences, the deployment restriction, the effective state and the origin for full URLs. */
export const AdminDiscoveryResponseSchema = z.strictObject({
  settings: DiscoverySettingsSchema,
  deployment: z.strictObject({ searchEngineIndexingPermitted: z.boolean() }),
  effective: PublicDiscoverySchema,
  publicOrigin: z.string().nullable(),
});

export type AdminDiscoveryResponse = z.infer<
  typeof AdminDiscoveryResponseSchema
>;
