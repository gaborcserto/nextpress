import { APPEARANCE_CATALOG, DEFAULT_APPEARANCE } from "@nextpress/shared";
import { SettingsSavedSchema } from "@nextpress/shared/settings-contracts";
import { APIError } from "better-auth/api";
import { afterEach, describe, expect, beforeEach, it, vi } from "vitest";

const { authState, prisma, bcryptHash, getDefaultUserRole, authHandler } =
  vi.hoisted(() => ({
    authState: { role: "ADMIN" as "ADMIN" | "EDITOR" | null },
    prisma: {
      siteSettings: { upsert: vi.fn(), findUnique: vi.fn() },
      oAuthProvider: { upsert: vi.fn(), findMany: vi.fn() },
      user: {
        findUniqueOrThrow: vi.fn(),
        count: vi.fn(),
        findMany: vi.fn(),
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      page: { groupBy: vi.fn() },
      $transaction: vi.fn(),
      $executeRaw: vi.fn(),
    },
    bcryptHash: vi.fn(),
    getDefaultUserRole: vi.fn(),
    authHandler: vi.fn(),
  }));

vi.mock("@nextpress/db/src/client", () => ({ prisma }));
vi.mock("@nextpress/db", () => ({ prisma }));

vi.mock("bcryptjs", () => ({ default: { hash: bcryptHash } }));

vi.mock("@/lib/settings/site-settings", () => ({
  FALLBACK_USER_ROLE: "SUBSCRIBER",
  SITE_SETTINGS_ID: "default",
  getDefaultUserRole,
}));

vi.mock("@/lib/auth/auth-server", () => ({
  getAuth: vi.fn(async () => ({
    handler: authHandler,
    $context: Promise.resolve({ password: { hash: bcryptHash } }),
  })),
  withAuth:
    (
      allowed: string[],
      handler: (
        request: Request,
        context: { params: Record<string, string> },
        auth: {
          session: { user: { id: string; role: string } };
          roleName: string;
        },
      ) => Promise<Response>,
    ) =>
    async (
      request: Request,
      context: { params?: Record<string, string> } = {},
    ) => {
      if (!authState.role) {
        return Response.json({ error: "Unauthorized" }, { status: 401 });
      }

      if (!allowed.includes(authState.role)) {
        return Response.json({ error: "Forbidden" }, { status: 403 });
      }

      return handler(
        request,
        { params: context.params ?? {} },
        {
          session: { user: { id: "admin-1", role: authState.role } },
          roleName: authState.role,
        },
      );
    },
}));

import { GET as getAppearanceCatalog } from "./settings/appearance/catalog/route";
import {
  GET as getAppearance,
  PUT as putAppearance,
} from "./settings/appearance/route";
import { GET as getSettings, PUT as putSettings } from "./settings/route";
import { PATCH as updateUserRole } from "./users/[id]/role/route";
import { DELETE as deleteUser } from "./users/[id]/route";
import { POST as createUser } from "./users/create/route";
import { GET as getUsers } from "./users/route";
import { GET as authGet, POST as authPost } from "../auth/[...all]/route";

const providers = [
  "apple",
  "discord",
  "facebook",
  "github",
  "google",
  "twitter",
] as const;

function request(method: string, body?: unknown) {
  return new Request("http://localhost/api/admin/test", {
    method,
    headers:
      body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function json(response: Response) {
  return response.json() as Promise<Record<string, unknown>>;
}

function settingsPayload() {
  return {
    siteName: " NextPress ",
    siteDescription: "A site",
    siteUrl: "https://example.com",
    ogImageUrl: "",
    defaultUserRole: "SUBSCRIBER",
    postListingMode: "PAGINATION",
    postsPerPage: 10,
    oauthProviders: providers.map((provider) => ({
      provider,
      enabled: false,
      clientId: "",
    })),
  };
}

beforeEach(() => {
  authState.role = "ADMIN";
  vi.resetAllMocks();
  prisma.user.findUniqueOrThrow.mockResolvedValue({
    role: { name: "SUBSCRIBER" },
  });
  prisma.user.count.mockResolvedValue(1);
  getDefaultUserRole.mockResolvedValue("SUBSCRIBER");
  authHandler.mockResolvedValue(Response.json({ handled: true }));
  bcryptHash.mockResolvedValue("hashed-password");
  prisma.siteSettings.upsert.mockResolvedValue({
    id: "default",
    siteName: "NextPress",
    siteDescription: "A site",
    siteUrl: "https://example.com",
    ogImageUrl: null,
    defaultUserRole: "SUBSCRIBER",
    postListingMode: "PAGINATION",
    postsPerPage: 10,
  });
  prisma.oAuthProvider.upsert.mockImplementation(
    async ({
      where,
      update,
    }: {
      where: { provider: string };
      update: object;
    }) => ({
      provider: where.provider,
      enabled: false,
      clientId: null,
      clientSecret: null,
      ...update,
    }),
  );
  prisma.oAuthProvider.findMany.mockResolvedValue(
    providers.map((provider) => ({
      provider,
      enabled: false,
      clientId: null,
      clientSecret: null,
    })),
  );
  prisma.$transaction.mockImplementation(
    async (callback: (tx: typeof prisma) => unknown) => callback(prisma),
  );
});

afterEach(() => vi.unstubAllEnvs());

describe("admin API route integration", () => {
  it.each([
    ["GET", authGet],
    ["POST", authPost],
  ])(
    "delegates Better Auth %s requests to the configured auth handler",
    async (method, route) => {
      const req = request(method);

      const response = await route(req);

      expect(response.status).toBe(200);
      expect(await json(response)).toEqual({ handled: true });
      expect(authHandler).toHaveBeenCalledWith(req);
    },
  );

  describe("authentication and users", () => {
    it("rejects an unauthenticated users request", async () => {
      authState.role = null;

      const response = await getUsers(request("GET"), { params: {} });

      expect(response.status).toBe(401);
      expect(await json(response)).toEqual({ error: "Unauthorized" });
      expect(prisma.user.findMany).not.toHaveBeenCalled();
    });

    it("rejects an authenticated non-admin users request", async () => {
      authState.role = "EDITOR";

      const response = await getUsers(request("GET"), { params: {} });

      expect(response.status).toBe(403);
      expect(prisma.user.findMany).not.toHaveBeenCalled();
    });

    it("lists users for an admin and flattens the related role", async () => {
      prisma.user.findMany.mockResolvedValue([
        {
          id: "user-1",
          name: "Ada",
          email: "ada@example.com",
          emailVerified: true,
          createdAt: new Date("2026-01-01"),
          updatedAt: new Date("2026-01-02"),
          image: null,
          avatarMedia: null,
          role: { name: "EDITOR" },
        },
        {
          id: "user-2",
          name: null,
          email: "missing-role@example.com",
          emailVerified: false,
          createdAt: new Date("2025-01-01"),
          updatedAt: new Date("2025-01-02"),
          image: null,
          avatarMedia: null,
          role: null,
        },
      ]);
      prisma.page.groupBy.mockResolvedValue([]);

      const response = await getUsers(request("GET"), { params: {} });

      expect(response.status).toBe(200);
      expect(await json(response)).toEqual([
        expect.objectContaining({
          id: "user-1",
          roleName: "EDITOR",
          stats: { posts: 0, pages: 0, drafts: 0 },
        }),
        expect.objectContaining({ id: "user-2", roleName: null }),
      ]);
    });

    it("maps a users repository failure to a stable 500 response", async () => {
      prisma.user.findMany.mockRejectedValue(new Error("database unavailable"));

      const response = await getUsers(request("GET"), { params: {} });

      expect(response.status).toBe(500);
      expect(await json(response)).toEqual({ error: "Unexpected error" });
    });
  });

  it("returns retryable 429 when admin provisioning encounters saturated password work", async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    bcryptHash.mockRejectedValueOnce(
      new APIError("TOO_MANY_REQUESTS", { message: "Too many requests" }),
    );
    const response = await createUser(
      request("POST", {
        name: "New",
        email: "new@example.com",
        role: "SUBSCRIBER",
        password: "a long passphrase",
      }),
      { params: {} },
    );
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("1");
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  describe("settings", () => {
    it("retrieves settings and provider status for an admin", async () => {
      prisma.oAuthProvider.findMany.mockResolvedValue(
        providers.map((provider) => ({
          provider,
          enabled: provider === "google",
          clientId: provider === "google" ? "google-client" : null,
          clientSecret: provider === "google" ? "google-secret" : null,
        })),
      );

      const response = await getSettings(request("GET"), { params: {} });
      const body = await json(response);

      expect(response.status).toBe(200);
      expect(body).toMatchObject({
        siteName: "NextPress",
        defaultUserRole: "SUBSCRIBER",
        postListingMode: "PAGINATION",
        postsPerPage: 10,
      });
      expect(body.oauthProviders).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            provider: "google",
            operational: true,
            hasClientId: true,
            hasClientSecret: true,
          }),
        ]),
      );
      expect(JSON.stringify(body)).not.toContain("google-secret");
      expect(JSON.stringify(body)).not.toContain("clientSecret");
    });

    it("persists a valid settings update and preserves an existing omitted secret", async () => {
      prisma.oAuthProvider.findMany.mockResolvedValue(
        providers.map((provider) => ({
          provider,
          enabled: provider === "google",
          clientId: provider === "google" ? "old-client" : null,
          clientSecret: provider === "google" ? "existing-secret" : null,
        })),
      );

      const response = await putSettings(
        request("PUT", {
          ...settingsPayload(),
          postListingMode: "LOAD_MORE",
          postsPerPage: 25,
          dateTime: {
            timeZone: "Europe/Budapest",
            dateFormat: "dmy",
            timeFormat: "12h-seconds",
          },
          oauthProviders: settingsPayload().oauthProviders.map((provider) =>
            provider.provider === "google"
              ? { ...provider, enabled: true, clientId: "new-client" }
              : provider,
          ),
        }),
        { params: {} },
      );

      expect(response.status).toBe(200);
      expect(SettingsSavedSchema.safeParse(await json(response)).success).toBe(
        true,
      );
      expect(prisma.siteSettings.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          update: expect.objectContaining({
            siteName: "NextPress",
            postListingMode: "LOAD_MORE",
            postsPerPage: 25,
            timeZone: "Europe/Budapest",
            dateFormat: "dmy",
            timeFormat: "12h-seconds",
          }),
        }),
      );
      expect(prisma.oAuthProvider.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { provider: "google" },
          update: expect.objectContaining({ clientId: "new-client" }),
        }),
      );
      expect(prisma.oAuthProvider.upsert.mock.calls.at(-1)).toBeDefined();
      const googleCall = prisma.oAuthProvider.upsert.mock.calls.find(
        ([value]) => value.where.provider === "google",
      );
      expect(googleCall?.[0].update).not.toHaveProperty("clientSecret");

      for (const field of [
        "websiteTemplate",
        "templateSettings",
        "colorMode",
      ]) {
        expect(
          prisma.siteSettings.upsert.mock.calls[0]?.[0].update,
        ).not.toHaveProperty(field);
      }
    });

    it.each([
      { timeZone: "+02:00", dateFormat: "iso", timeFormat: "24h" },
      { timeZone: "UTC", dateFormat: "arbitrary", timeFormat: "24h" },
      { timeZone: "UTC", dateFormat: "iso", timeFormat: "arbitrary" },
    ])("rejects invalid site date/time settings: %j", async (dateTime) => {
      const response = await putSettings(
        request("PUT", { ...settingsPayload(), dateTime }),
        { params: {} },
      );

      expect(response.status).toBe(400);
      expect(prisma.siteSettings.upsert).not.toHaveBeenCalled();
    });

    it("reports effective credentials after clearing a stored client ID and submitting whitespace", async () => {
      vi.stubEnv("GITHUB_CLIENT_ID", "synthetic-env-client");
      vi.stubEnv("GITHUB_CLIENT_SECRET", "synthetic-env-secret");
      vi.stubEnv("GOOGLE_CLIENT_ID", "");
      vi.stubEnv("GOOGLE_CLIENT_SECRET", "");
      const payload = settingsPayload();

      const response = await putSettings(
        request("PUT", {
          ...payload,
          oauthProviders: payload.oauthProviders.map((row) => ({
            ...row,
            enabled: row.provider === "github",
            clientId: "  ",
            clientSecret: "  ",
          })),
        }),
        { params: {} },
      );

      expect(response.status).toBe(200);
      const body = await json(response);
      expect(body.oauthProviders).toEqual(
        expect.arrayContaining([
          {
            provider: "github",
            hasClientId: true,
            hasClientSecret: true,
            operational: true,
          },
          {
            provider: "google",
            hasClientId: false,
            hasClientSecret: false,
            operational: false,
          },
        ]),
      );
      expect(prisma.oAuthProvider.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { provider: "github" },
          update: { enabled: true, clientId: null, settingsId: "default" },
        }),
      );
      expect(JSON.stringify(body)).not.toMatch(
        /synthetic-env|clientSecret|clientId/,
      );
    });

    it.each([
      [
        "invalid JSON",
        new Request("http://localhost/api/admin/settings", {
          method: "PUT",
          body: "{",
        }),
      ],
      [
        "invalid provider set",
        request("PUT", { ...settingsPayload(), oauthProviders: [] }),
      ],
      [
        "invalid URL",
        request("PUT", { ...settingsPayload(), siteUrl: "ftp://example.com" }),
      ],
      [
        "invalid listing mode",
        request("PUT", {
          ...settingsPayload(),
          postListingMode: "INFINITE_SCROLL",
        }),
      ],
      [
        "too few posts per page",
        request("PUT", { ...settingsPayload(), postsPerPage: 0 }),
      ],
      [
        "too many posts per page",
        request("PUT", { ...settingsPayload(), postsPerPage: 51 }),
      ],
      [
        "fractional posts per page",
        request("PUT", { ...settingsPayload(), postsPerPage: 1.5 }),
      ],
    ])("rejects %s with a 400 response", async (_name, req) => {
      const response = await putSettings(req, { params: {} });

      expect(response.status).toBe(400);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it("rejects an enabled provider without credentials", async () => {
      const payload = settingsPayload();
      payload.oauthProviders[0] = {
        provider: "apple",
        enabled: true,
        clientId: "",
      };

      const response = await putSettings(request("PUT", payload), {
        params: {},
      });

      expect(response.status).toBe(400);
      expect(await json(response)).toEqual({
        error: "Provider apple is missing required credentials",
      });
    });

    it("does not leak settings persistence failures", async () => {
      prisma.oAuthProvider.findMany.mockRejectedValue(
        new Error("secret database detail"),
      );

      const response = await putSettings(request("PUT", settingsPayload()), {
        params: {},
      });

      expect(response.status).toBe(500);
      expect(await json(response)).toEqual({ error: "Unexpected error" });
    });
  });

  describe("user mutations", () => {
    it("creates a user with the configured default role", async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue({
        id: "user-1",
        email: "new@example.com",
        name: "New User",
        role: { name: "SUBSCRIBER" },
      });

      const response = await createUser(
        request("POST", {
          email: " New@Example.com ",
          name: " New User ",
          password: "a long passphrase",
        }),
        { params: {} },
      );

      expect(response.status).toBe(201);
      expect(await json(response)).toEqual({
        id: "user-1",
        email: "new@example.com",
        name: "New User",
        role: { name: "SUBSCRIBER" },
        roleName: "SUBSCRIBER",
      });
      expect(bcryptHash).toHaveBeenCalledWith("a long passphrase");
      const data = prisma.user.create.mock.calls[0]?.[0].data;
      expect(data.accounts.create).toEqual({
        provider: "credential",
        providerAccountId: data.id,
        password: "hashed-password",
      });
    });

    it("rejects malformed user creation input", async () => {
      const response = await createUser(
        request("POST", { email: "not-an-email", role: "OWNER" }),
        {
          params: {},
        },
      );

      expect(response.status).toBe(400);
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
    });

    it.each([
      { email: "not-an-email" },
      { email: "user@example.com", password: "short" },
      { email: "user@example.com", password: "" },
      { email: "user@example.com", password: "a".repeat(129) },
      { email: "user@example.com", password: "😀".repeat(8) },
    ])(
      "rejects invalid credential provisioning before persistence: %j",
      async (body) => {
        const response = await createUser(request("POST", body), {
          params: {},
        });
        expect(response.status).toBe(400);
        expect(prisma.user.create).not.toHaveBeenCalled();
        expect(bcryptHash).not.toHaveBeenCalled();
      },
    );

    it("returns a conflict for an existing email", async () => {
      prisma.user.findUnique.mockResolvedValue({ id: "existing" });

      const response = await createUser(
        request("POST", { email: "existing@example.com" }),
        {
          params: {},
        },
      );

      expect(response.status).toBe(409);
      expect(await json(response)).toEqual({ error: "Email already exists" });
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it("updates a valid role and rejects unsupported roles", async () => {
      const invalid = await updateUserRole(
        request("PATCH", { role: "OWNER" }),
        {
          params: { id: "user-1" },
        },
      );
      expect(invalid.status).toBe(400);

      prisma.user.update.mockResolvedValue({
        id: "user-1",
        role: { name: "EDITOR" },
      });
      const valid = await updateUserRole(request("PATCH", { role: "EDITOR" }), {
        params: { id: "user-1" },
      });

      expect(valid.status).toBe(200);
      expect(await json(valid)).toEqual({ id: "user-1", roleName: "EDITOR" });
      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "user-1" },
          data: { role: { connect: { name: "EDITOR" } } },
        }),
      );
    });

    it("rejects deletion and demotion of the last administrator", async () => {
      prisma.user.findUniqueOrThrow.mockResolvedValue({
        role: { name: "ADMIN" },
      });
      const deletion = await deleteUser(request("DELETE"), {
        params: { id: "last-admin" },
      });

      const demotion = await updateUserRole(
        request("PATCH", { role: "EDITOR" }),
        { params: { id: "last-admin" } },
      );
      expect(deletion.status).toBe(409);
      expect(demotion.status).toBe(409);
      expect(prisma.user.delete).not.toHaveBeenCalled();
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it("returns 404 when deleting a missing user", async () => {
      prisma.user.delete.mockRejectedValue({ code: "P2025" });

      const response = await deleteUser(request("DELETE"), {
        params: { id: "missing" },
      });

      expect(response.status).toBe(404);
      expect(await json(response)).toEqual({ error: "User not found" });
    });
  });
});

describe("appearance-only settings updates", () => {
  const appearance = {
    websiteTemplate: "magazine",
    colorMode: "dark",
    templateSettings: {
      minimal: { accent: "teal", showSidebar: false },
      magazine: {
        accent: "gold",
        showSidebar: true,
      },
    },
  };
  it.each([null, "EDITOR"] as const)("denies role %s", async (role) => {
    authState.role = role;
    expect(
      (await getAppearanceCatalog(request("GET"), { params: {} })).status,
    ).toBe(role ? 403 : 401);
    expect(
      (await putAppearance(request("PUT", appearance), { params: {} })).status,
    ).toBe(role ? 403 : 401);
    expect(prisma.siteSettings.upsert).not.toHaveBeenCalled();
  });
  it("returns the available templates and their selectable accents", async () => {
    const response = await getAppearanceCatalog(request("GET"), { params: {} });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(APPEARANCE_CATALOG);
    expect(prisma.siteSettings.findUnique).not.toHaveBeenCalled();
  });
  it.each([
    { websiteTemplate: "corporate" },
    { websiteTemplate: "blog" },
    { templateSettings: "classic" },
    { templateSettings: { minimal: { accent: "red" } } },
    { colorMode: "sepia" },
    { defaultUserRole: "ADMIN" },
  ])("rejects invalid writes %j", async (invalid) => {
    const response = await putAppearance(
      request("PUT", { ...appearance, ...invalid }),
      { params: {} },
    );
    expect(response.status).toBe(400);
    expect(prisma.siteSettings.upsert).not.toHaveBeenCalled();
  });
  it("writes only appearance without touching general, role or OAuth settings", async () => {
    prisma.siteSettings.upsert.mockResolvedValue(appearance);
    const response = await putAppearance(request("PUT", appearance), {
      params: {},
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(appearance);
    expect(prisma.siteSettings.upsert).toHaveBeenCalledWith({
      where: { id: "default" },
      create: { id: "default", ...appearance },
      update: appearance,
      select: {
        websiteTemplate: true,
        templateSettings: true,
        colorMode: true,
      },
    });
    expect(prisma.oAuthProvider.upsert).not.toHaveBeenCalled();
  });
});

it("reads only appearance through the administrative appearance operation", async () => {
  prisma.siteSettings.findUnique.mockResolvedValue({
    websiteTemplate: "magazine",
    templateSettings: DEFAULT_APPEARANCE.templateSettings,
    colorMode: "system",
  });
  const response = await getAppearance(request("GET"), { params: {} });
  expect(await response.json()).toEqual({
    ...DEFAULT_APPEARANCE,
    websiteTemplate: "magazine",
    colorMode: "system",
  });
  expect(prisma.siteSettings.findUnique).toHaveBeenCalledWith({
    where: { id: "default" },
    select: { websiteTemplate: true, templateSettings: true, colorMode: true },
  });
});

it("uses safe defaults when the stored template has become unavailable", async () => {
  prisma.siteSettings.findUnique.mockResolvedValue({
    websiteTemplate: "retired",
    templateSettings: "not-json",
    colorMode: "obsolete",
  });

  const response = await getAppearance(request("GET"), { params: {} });

  expect(await response.json()).toEqual(DEFAULT_APPEARANCE);
  expect(prisma.siteSettings.upsert).not.toHaveBeenCalled();
});
