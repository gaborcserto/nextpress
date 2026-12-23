import { DEFAULT_APPEARANCE } from "@nextpress/shared";
import {
  SettingsResponseSchema,
  SettingsSavedSchema,
} from "@nextpress/shared/settings-contracts";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { disposableDatabaseName } from "../testing/disposable-database";
import { verifyDisposableDatabase } from "../testing/docker-database";

const origin = "http://localhost:49101";
const password = "phase 13.10.1 integration passphrase";
const testDatabaseUrl = process.env.NEXTPRESS_SECURITY_TEST_DATABASE_URL;
const runId = randomUUID();
const settingsEmail = `settings-${runId}@example.invalid`;
const { requestHeaders } = vi.hoisted(() => ({
  requestHeaders: vi.fn(async () => new Headers()),
}));
vi.mock("next/headers", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/headers")>()),
  headers: requestHeaders,
}));

let prisma!: typeof import("@nextpress/db/src/client").prisma;
let getAuth!: typeof import("./auth-server").getAuth;

function authRequest(path: string, body: unknown, cookie?: string) {
  return new Request(`${origin}/api/auth${path}`, {
    method: "POST",
    headers: {
      origin,
      "content-type": "application/json",
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify(body),
  });
}

function sessionCookie(response: Response) {
  const value = response.headers
    .getSetCookie()
    .find((header) => header.startsWith("better-auth.session_token="));

  if (!value) {
    throw new Error("Expected a development session cookie");
  }

  return value.split(";", 1)[0];
}

describe.skipIf(!testDatabaseUrl)(
  "OAuth settings persistence integration",
  () => {
    beforeAll(async () => {
      const configuredTestDatabaseUrl = testDatabaseUrl;

      if (!configuredTestDatabaseUrl) {
        throw new Error("Missing isolated integration database URL");
      }

      const expectedName = disposableDatabaseName(
        configuredTestDatabaseUrl,
        process.env.DATABASE_URL,
        "security",
      );
      const candidate = (await import("@nextpress/db/src/client")).prisma;
      await verifyDisposableDatabase(expectedName, candidate);
      prisma = candidate;
      ({ getAuth } = await import("./auth-server"));
      vi.stubEnv("BETTER_AUTH_URL", origin);
      vi.stubEnv(
        "BETTER_AUTH_SECRET",
        "phase-13-10-1-local-integration-secret",
      );
      const roles = await prisma.role.findMany({
        where: { name: { in: ["ADMIN", "EDITOR", "AUTHOR", "SUBSCRIBER"] } },
        select: { name: true },
      });

      if (roles.length !== 4) {
        throw new Error(
          "Seed the standard roles before running the PostgreSQL security integration test",
        );
      }
    });

    afterAll(async () => {
      vi.unstubAllEnvs();

      if (!prisma) {
        return;
      }

      await verifyDisposableDatabase(
        disposableDatabaseName(
          testDatabaseUrl,
          process.env.DATABASE_URL,
          "security",
        ),
        prisma,
      );

      try {
        await prisma.user.deleteMany({ where: { email: settingsEmail } });
      } finally {
        await prisma.$disconnect();
      }
    });

    it("reports environment fallback after clearing a stored client ID in PostgreSQL", async () => {
      const cookie = await signInSettingsAdmin();
      requestHeaders.mockResolvedValue(new Headers({ cookie }));
      vi.stubEnv("GITHUB_CLIENT_ID", "synthetic-fallback-client");
      vi.stubEnv("GITHUB_CLIENT_SECRET", "synthetic-fallback-secret");

      try {
        const route = await import("@/app/api/admin/settings/route");
        const url = `${origin}/api/admin/settings`;
        const context = { params: {} };
        const settings = await expectFallbackThenStoreClient(
          route,
          url,
          context,
        );

        await expectStoredClientSaved(route, url, context, settings);
        await expectRolledBackSave(route, url, context, settings);
        await expectRejectedAppearanceSave(route, url, context, settings);
      } finally {
        requestHeaders.mockReset();
      }
    });
  },
);

type SettingsRoute = typeof import("@/app/api/admin/settings/route");
type SettingsContext = Parameters<SettingsRoute["GET"]>[1];
type SettingsSnapshot = ReturnType<typeof SettingsResponseSchema.parse>;

async function signInSettingsAdmin() {
  const auth = await getAuth();

  const signup = await auth.handler(
    authRequest("/sign-up/email", {
      name: "Settings integration admin",
      email: settingsEmail,
      password,
    }),
  );
  expect(signup.status).toBe(200);
  await prisma.user.update({
    where: { email: settingsEmail },
    data: { role: { connect: { name: "ADMIN" } } },
  });
  const signIn = await auth.handler(
    authRequest("/sign-in/email", { email: settingsEmail, password }),
  );
  expect(signIn.status).toBe(200);

  return sessionCookie(signIn);
}

// Reads the environment fallback, then stores a client ID that the next save must not reveal.
async function expectFallbackThenStoreClient(
  route: SettingsRoute,
  url: string,
  context: SettingsContext,
) {
  const response = await route.GET(new Request(url), context);
  expect(response.status).toBe(200);
  const settings = SettingsResponseSchema.parse(await response.json());
  expect(
    settings.oauthProviders.find((row) => row.provider === "github"),
  ).toMatchObject({ enabled: true, clientId: "", operational: true });
  expect(await prisma.oAuthProvider.count()).toBe(0);
  expect(await prisma.siteSettings.count()).toBe(0);

  await prisma.siteSettings.create({
    data: {
      id: "default",
      oauthProviders: {
        create: {
          provider: "github",
          clientId: "synthetic-stored-client",
        },
      },
    },
  });

  return settings;
}

async function expectStoredClientSaved(
  route: SettingsRoute,
  url: string,
  context: SettingsContext,
  settings: SettingsSnapshot,
) {
  const saved = await route.PUT(
    new Request(url, {
      method: "PUT",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify({
        ...settings,
        appearance: {
          websiteTemplate: "magazine",
          templateSettings: DEFAULT_APPEARANCE.templateSettings,
          colorMode: "dark",
        },
        siteName: "NextPress",
        oauthProviders: settings.oauthProviders.map((row) => ({
          ...row,
          ...(row.provider === "github"
            ? { enabled: true, clientId: "", clientSecret: "  " }
            : {}),
        })),
      }),
    }),
    context,
  );

  expect(saved.status).toBe(200);
  const body = await saved.text();
  expect(/synthetic-fallback|clientSecret|clientId/.test(body)).toBe(false);
  const status = SettingsSavedSchema.parse(JSON.parse(body));
  expect(
    status.oauthProviders.find((row) => row.provider === "github"),
  ).toEqual({
    provider: "github",
    hasClientId: true,
    hasClientSecret: true,
    operational: true,
  });

  const stored = await prisma.oAuthProvider.findUniqueOrThrow({
    where: { provider: "github" },
    select: { enabled: true, clientId: true, clientSecret: true },
  });
  expect(
    stored.enabled && stored.clientId === null && stored.clientSecret === null,
  ).toBe(true);

  const persisted = await prisma.siteSettings.findUniqueOrThrow({
    where: { id: "default" },
    select: {
      siteName: true,
      websiteTemplate: true,
      templateSettings: true,
      colorMode: true,
    },
  });
  expect(persisted).toEqual({
    siteName: "NextPress",
    websiteTemplate: "magazine",
    templateSettings: DEFAULT_APPEARANCE.templateSettings,
    colorMode: "dark",
  });
}

// A failing OAuth write must roll back the site settings in the same transaction.
async function expectRolledBackSave(
  route: SettingsRoute,
  url: string,
  context: SettingsContext,
  settings: SettingsSnapshot,
) {
  await prisma.$executeRawUnsafe(
    `CREATE FUNCTION settings_reject_oauth_update() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic OAuth persistence failure'; END $$`,
  );
  await prisma.$executeRawUnsafe(
    `CREATE TRIGGER settings_reject_oauth_update BEFORE UPDATE ON "OAuthProvider" FOR EACH ROW EXECUTE FUNCTION settings_reject_oauth_update()`,
  );

  try {
    const rollback = await route.PUT(
      new Request(url, {
        method: "PUT",
        headers: { origin, "content-type": "application/json" },
        body: JSON.stringify({
          ...settings,
          siteName: "Must roll back",
          appearance: {
            websiteTemplate: "minimal",
            templateSettings: DEFAULT_APPEARANCE.templateSettings,
            colorMode: "light",
          },
        }),
      }),
      context,
    );

    expect(rollback.status).toBe(500);
    await expect(
      prisma.siteSettings.findUniqueOrThrow({
        where: { id: "default" },
        select: {
          siteName: true,
          websiteTemplate: true,
          colorMode: true,
        },
      }),
    ).resolves.toEqual({
      siteName: "NextPress",
      websiteTemplate: "magazine",
      colorMode: "dark",
    });
  } finally {
    await prisma.$executeRawUnsafe(
      `DROP TRIGGER settings_reject_oauth_update ON "OAuthProvider"`,
    );
    await prisma.$executeRawUnsafe(
      `DROP FUNCTION settings_reject_oauth_update()`,
    );
  }
}

async function expectRejectedAppearanceSave(
  route: SettingsRoute,
  url: string,
  context: SettingsContext,
  settings: SettingsSnapshot,
) {
  const invalid = await route.PUT(
    new Request(url, {
      method: "PUT",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify({
        ...settings,
        siteName: "Must not persist",
        appearance: {
          websiteTemplate: "retired",
          templateSettings: "unknown",
          colorMode: "dark",
        },
      }),
    }),
    context,
  );
  expect(invalid.status).toBe(400);
  await expect(
    prisma.siteSettings.findUniqueOrThrow({
      where: { id: "default" },
      select: { siteName: true, websiteTemplate: true, colorMode: true },
    }),
  ).resolves.toEqual({
    siteName: "NextPress",
    websiteTemplate: "magazine",
    colorMode: "dark",
  });
}
