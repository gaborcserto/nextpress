export const runtime = "nodejs";

import { prisma } from "@nextpress/db/src/client";
import { PostListingModeSchema, PostsPerPageSchema } from "@nextpress/shared";
import {
  SettingsPayloadSchema,
  SettingsUpdateSchema,
} from "@nextpress/shared/settings-contracts";
import { readSiteDateTime } from "@nextpress/shared/site-date-time";

import { bad, ok, internalError } from "@/lib/api";
import { withAuth } from "@/lib/auth/auth-server";
import { OAUTH_PROVIDERS } from "@/lib/auth/oauth-providers";
import {
  getOAuthProviderStatus,
  readOAuthProviderRows,
  type OAuthProviderRow,
} from "@/lib/auth/oauth-providers.server";
import { isRole } from "@/lib/auth/roles";
import {
  FALLBACK_USER_ROLE,
  SITE_SETTINGS_ID,
} from "@/lib/settings/site-settings";

import type { SettingsApiPayload } from "@nextpress/shared/settings-contracts";

function isSettingsPayload(value: unknown): value is SettingsApiPayload {
  return SettingsPayloadSchema.safeParse(value).success;
}

function validOptionalUrl(value: string) {
  if (!value.trim()) {
    return true;
  }

  try {
    const url = new URL(value);

    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

async function readSettings() {
  return prisma.siteSettings.findUnique({
    where: { id: SITE_SETTINGS_ID },
    select: {
      siteName: true,
      siteDescription: true,
      siteUrl: true,
      ogImageUrl: true,
      defaultUserRole: true,
      postListingMode: true,
      postsPerPage: true,
      timeZone: true,
      dateFormat: true,
      timeFormat: true,
    },
  });
}

export const GET = withAuth(["ADMIN"], async () => {
  try {
    const [settings, providers] = await Promise.all([
      readSettings(),
      readOAuthProviderRows(),
    ]);

    return ok(settingsResponse(settings, providers));
  } catch (error) {
    return internalError(error);
  }
});

/** Stored values fall back to documented defaults; provider rows are shown with their operational status. */
function settingsResponse(
  settings: Awaited<ReturnType<typeof readSettings>>,
  providers: Awaited<ReturnType<typeof readOAuthProviderRows>>,
) {
  const byName = new Map(
    providers.map((provider) => [provider.provider, provider]),
  );

  return {
    dateTime: readSiteDateTime(settings),
    siteName: settings?.siteName ?? "NextPress",
    siteDescription: settings?.siteDescription ?? "",
    siteUrl: settings?.siteUrl ?? "",
    ogImageUrl: settings?.ogImageUrl ?? "",
    defaultUserRole: isRole(settings?.defaultUserRole)
      ? settings.defaultUserRole
      : FALLBACK_USER_ROLE,
    postListingMode:
      PostListingModeSchema.safeParse(settings?.postListingMode).data ??
      "PAGINATION",
    postsPerPage:
      PostsPerPageSchema.safeParse(settings?.postsPerPage).data ?? 10,
    oauthProviders: OAUTH_PROVIDERS.map((provider) => {
      const row = byName.get(provider) ?? {
        provider,
        enabled: false,
        clientId: null,
        clientSecret: null,
      };

      return {
        provider,
        enabled: row.enabled,
        clientId: row.clientId ?? "",
        ...getOAuthProviderStatus(row),
      };
    }),
  };
}

export const PUT = withAuth(
  ["ADMIN"],
  async (req) => {
    let body: unknown;

    try {
      body = await req.json();
    } catch {
      return bad("Invalid JSON");
    }

    if (!isSettingsPayload(body)) {
      return bad("Invalid settings payload");
    }

    const fieldError = settingsFieldError(body);

    if (fieldError) {
      return bad(fieldError);
    }

    let existing: OAuthProviderRow[];

    try {
      existing = await prisma.oAuthProvider.findMany({
        where: { provider: { in: [...OAUTH_PROVIDERS] } },
        select: {
          provider: true,
          enabled: true,
          clientId: true,
          clientSecret: true,
        },
      });
    } catch (error) {
      return internalError(error);
    }

    const credentialError = providerCredentialError(
      body.oauthProviders,
      new Map(existing.map((row) => [row.provider, row])),
    );

    if (credentialError) {
      return bad(credentialError);
    }

    if (!SettingsUpdateSchema.safeParse(body).success) {
      return bad("Invalid settings payload");
    }

    try {
      const oauthProviders = await saveSettings(body);

      return ok({ ok: true, oauthProviders });
    } catch (error) {
      return internalError(error);
    }
  },
  "settings",
);

/** Length and presence limits for the site fields; the first failing rule is the message returned. */
function settingsFieldError(body: SettingsApiPayload): string | null {
  if (!body.siteName.trim() || body.siteName.length > 200) {
    return "Site name is required and must not exceed 200 characters";
  }

  if (body.siteDescription.length > 1000) {
    return "Site description must not exceed 1000 characters";
  }

  if (!PostsPerPageSchema.safeParse(body.postsPerPage).success) {
    return "Posts per page must be an integer between 1 and 50";
  }

  if (body.siteUrl.length > 2000 || body.ogImageUrl.length > 2000) {
    return "Site URL and OG image URL must not exceed 2000 characters";
  }

  if (!validOptionalUrl(body.siteUrl) || !validOptionalUrl(body.ogImageUrl)) {
    return "Site URL and OG image URL must be valid HTTP(S) URLs";
  }

  return null;
}

/** An enabled provider needs credentials; a blank secret keeps the stored one. */
function providerCredentialError(
  inputs: SettingsApiPayload["oauthProviders"],
  existingByName: Map<string, OAuthProviderRow>,
): string | null {
  for (const input of inputs) {
    if (
      input.clientId.length > 2000 ||
      (input.clientSecret?.length ?? 0) > 10000
    ) {
      return `Credentials are too long for provider: ${input.provider}`;
    }

    const current = existingByName.get(input.provider);
    const clientSecret = input.clientSecret?.trim();
    const candidate: OAuthProviderRow = {
      provider: input.provider,
      enabled: input.enabled,
      clientId: input.clientId,
      clientSecret: clientSecret || current?.clientSecret || null,
    };

    if (input.enabled && !getOAuthProviderStatus(candidate).operational) {
      return `Provider ${input.provider} is missing required credentials`;
    }
  }

  return null;
}

async function saveSettings(body: SettingsApiPayload) {
  const data = {
    siteName: body.siteName.trim(),
    siteDescription: body.siteDescription.trim() || null,
    siteUrl: body.siteUrl.trim() || null,
    ogImageUrl: body.ogImageUrl.trim() || null,
    defaultUserRole: body.defaultUserRole,
    postListingMode: body.postListingMode,
    postsPerPage: body.postsPerPage,
    timeZone: body.dateTime?.timeZone,
    dateFormat: body.dateTime?.dateFormat,
    timeFormat: body.dateTime?.timeFormat,
    ...(body.appearance ?? {}),
  };

  return prisma.$transaction(async (tx) => {
    const settings = await tx.siteSettings.upsert({
      where: { id: SITE_SETTINGS_ID },
      create: { id: SITE_SETTINGS_ID, ...data },
      update: data,
      select: { id: true },
    });

    return saveProviderSettings(tx, body.oauthProviders, settings.id);
  });
}

async function saveProviderSettings(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  inputs: SettingsApiPayload["oauthProviders"],
  settingsId: string,
) {
  const statuses = [];

  for (const input of inputs) {
    const row = await tx.oAuthProvider.upsert({
      where: { provider: input.provider },
      create: {
        provider: input.provider,
        enabled: input.enabled,
        clientId: input.clientId.trim() || null,
        clientSecret: input.clientSecret?.trim() || null,
        settingsId,
      },
      update: {
        enabled: input.enabled,
        clientId: input.clientId.trim() || null,
        ...(input.clientSecret?.trim()
          ? { clientSecret: input.clientSecret.trim() }
          : {}),
        settingsId,
      },
      select: {
        provider: true,
        enabled: true,
        clientId: true,
        clientSecret: true,
      },
    });

    statuses.push({
      provider: input.provider,
      ...getOAuthProviderStatus(row),
    });
  }

  return statuses;
}
