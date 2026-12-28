import { WorkingAggregateEnvelopeSchema } from "@nextpress/shared/working-aggregate";
import { chromium, expect as playwrightExpect } from "@playwright/test";
import { hash } from "bcryptjs";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "pg";
import { afterAll, beforeAll, expect } from "vitest";

import { disposableDatabaseName } from "./disposable-database";
import { verifyDisposableDatabase } from "./docker-database";
import {
  rehearsalAppDiagnostics,
  startRehearsalApp,
  stopRehearsalApps,
} from "./rehearsal-app-processes";

import type { WorkingAggregateEnvelope } from "@nextpress/shared/working-aggregate";
import type { Browser, Page } from "@playwright/test";

const ownerUrl = process.env.NEXTPRESS_CONTENT_TEST_DATABASE_URL;
const appUrl = process.env.NEXTPRESS_PRIVATE_TEST_DATABASE_URL;
const apiOrigin = "http://localhost:49312";
const adminOrigin = "http://localhost:49311";
const webOrigin = "http://localhost:49310";
const browserTimeoutMs = 20_000;
const browserExpect = playwrightExpect.configure({ timeout: browserTimeoutMs });
const password = "Disposable private rehearsal passphrase 2026";
const email = `private-${randomUUID()}@example.invalid`;
const authorId = `private-${randomUUID()}`;
const tagId = `private-tag-${randomUUID()}`;
let db: typeof import("@nextpress/db/src/client").prisma;
let client: Client;
let cookie = "";
let previewStorageRoot: string | undefined;
let browserLaunch: Promise<Browser> | undefined;
const originalMediaStorageRoot = process.env.MEDIA_STORAGE_ROOT;

async function startApp(workspace: "api" | "admin" | "web", port: number) {
  await startRehearsalApp(workspace, port, {
    ...process.env,
    NODE_ENV: "development",
    NEXTPRESS_E2E: "1",
    DATABASE_URL: appUrl,
    NEXTPRESS_PRIVATE_DRAFT_REHEARSAL: "enabled",
    BETTER_AUTH_URL: adminOrigin,
    NEXT_PUBLIC_BETTER_AUTH_URL: adminOrigin,
    NEXT_PUBLIC_ADMIN_URL: adminOrigin,
    BETTER_AUTH_SECRET: "private-rehearsal-disposable-auth-secret-2026",
    API_INTERNAL_ORIGIN: apiOrigin,
    NEXT_PUBLIC_PREVIEW_ORIGIN: webOrigin,
    PREVIEW_ADMIN_ORIGIN: adminOrigin,
  });
}

async function browserForRehearsal() {
  browserLaunch ??= chromium
    .launch({ headless: true })
    .catch((error: unknown) => {
      browserLaunch = undefined;
      throw error;
    });

  const browser = await browserLaunch;

  if (!browser.isConnected()) {
    throw new Error("The shared rehearsal browser disconnected");
  }

  return browser;
}

// The origin is fixed per client so that every request keeps four parameters.
function httpFrom(origin: string) {
  return (path: string, method = "GET", body?: unknown, session = cookie) =>
    fetch(`${apiOrigin}${path}`, {
      method,
      headers: {
        origin,
        ...(session ? { cookie: session } : {}),
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(30000),
    });
}

const http = httpFrom(adminOrigin);

async function seed(kind: "PAGE" | "POST") {
  return db.page.create({
    data: {
      type: kind,
      title: "Public original",
      slug: `private-http-${randomUUID()}`,
      content: "Historical bytes",
      status: "PUBLISHED",
      publishedAt: new Date("2020-01-01T00:00:00Z"),
      authorId,
      layout: "EVENT_PAGE",
      eventLocation: "Historical location",
      taxonomies: { create: { taxonomyId: tagId } },
      inHeaderMenu: true,
    },
  });
}

async function load(id: string) {
  const response = await http(`/api/private-drafts/${id}`);
  expect(response.status).toBe(200);

  return WorkingAggregateEnvelopeSchema.parse(await response.json());
}

function command(draft: WorkingAggregateEnvelope, patch = {}) {
  return {
    requestId: randomUUID(),
    expectedDraftVersion: draft.version,
    expectedSourceVersion: draft.sourceVersion,
    edit: {
      expectedVersion: draft.aggregate.baseVersion,
      expectedFingerprint: draft.aggregate.baseFingerprint,
      patch,
    },
  };
}

async function withUserRole<T>(roleId: string, run: () => Promise<T>) {
  const user = await db.user.findUniqueOrThrow({
    where: { id: authorId },
    select: { roleId: true },
  });

  try {
    await db.user.update({ where: { id: authorId }, data: { roleId } });

    return await run();
  } finally {
    await db.user.update({
      where: { id: authorId },
      data: { roleId: user.roleId },
    });
  }
}

async function withPageAuthor<T>(
  pageId: string,
  authorIdValue: string | null,
  run: () => Promise<T>,
) {
  const page = await db.page.findUniqueOrThrow({
    where: { id: pageId },
    select: { authorId: true },
  });

  try {
    await db.page.update({
      where: { id: pageId },
      data: { authorId: authorIdValue },
    });

    return await run();
  } finally {
    await db.page.update({
      where: { id: pageId },
      data: { authorId: page.authorId },
    });
  }
}

async function withTemporaryAppearance<T>(run: () => Promise<T>) {
  const original = await db.siteSettings.findUnique({
    where: { id: "default" },
    select: {
      websiteTemplate: true,
      templateSettings: true,
      postsPerPage: true,
    },
  });

  try {
    return await run();
  } finally {
    if (original) {
      await db.siteSettings.update({
        where: { id: "default" },
        data: {
          ...original,
          templateSettings: original.templateSettings ?? {},
        },
      });
    } else {
      await db.siteSettings.deleteMany({ where: { id: "default" } });
    }
  }
}

async function signIn(page: Page, rememberedEmail?: string) {
  if (rememberedEmail) {
    await page.addInitScript(
      ({ origin, emailValue }) => {
        if (location.origin === origin) {
          localStorage.setItem("nextpress.admin.remembered-email", emailValue);
        }
      },
      { origin: adminOrigin, emailValue: rememberedEmail },
    );
  }

  await page.goto(`${adminOrigin}/auth/sign-in`);
  const emailInput = page.getByLabel("Email", { exact: true });

  if (rememberedEmail) {
    await browserExpect(emailInput).toHaveValue(rememberedEmail, {
      timeout: browserTimeoutMs,
    });
  }

  await emailInput.fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  const signInButton = page.getByRole("button", {
    name: "Sign in",
    exact: true,
  });

  const [response] = await Promise.all([
    page.waitForResponse(
      (candidate) =>
        candidate.url() === `${adminOrigin}/api/auth/sign-in/email` &&
        candidate.request().method() === "POST",
    ),
    signInButton.click(),
  ]);

  expect(response.status()).toBe(200);
  await page.waitForURL(`${adminOrigin}/admin`);
}

function configureBrowserPage(page: Page) {
  page.setDefaultTimeout(browserTimeoutMs);
  page.setDefaultNavigationTimeout(browserTimeoutMs);
}

async function observePreviewSnapshots(page: Page) {
  await page.addInitScript(() => {
    window.addEventListener("message", ({ data }) => {
      if (
        data?.type === "nextpress:preview" &&
        typeof data.snapshot?.layout === "string"
      ) {
        document.documentElement.dataset.previewLayout = data.snapshot.layout;
        document.documentElement.dataset.previewTitle = data.snapshot.title;
      }
    });
  });
}

function captureBrowserErrors(page: Page) {
  const errors: string[] = [];

  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(`console: ${message.text()}`);
    }
  });
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("requestfailed", (request) => {
    errors.push(
      `request failed: ${request.url()} (${request.failure()?.errorText ?? "unknown"})`,
    );
  });
  page.on("response", (response) => {
    if (response.status() >= 400) {
      errors.push(`HTTP ${response.status()}: ${response.url()}`);
    }
  });

  return errors;
}

async function browserDiagnostics(page: Page, errors: string[]) {
  const frames = await Promise.all(
    page.frames().map(async (frame) => {
      let body = "unavailable";

      try {
        body = (await frame.locator("body").innerText({ timeout: 1_000 }))
          .slice(0, 500)
          .replace(/\s+/g, " ");
      } catch {
        // A frame may navigate or close while diagnostics are collected.
      }

      return `${frame.url()}: ${body}`;
    }),
  );

  return [...errors.slice(-30), ...frames].join("\n");
}

// Ordered startup: each step proves the target before the next one mutates it.
async function verifyOwnerDatabase() {
  const name = disposableDatabaseName(
    ownerUrl,
    process.env.DATABASE_URL,
    "content",
  );
  db = (await import("@nextpress/db/src/client")).prisma;
  await verifyDisposableDatabase(name, db);
  const target = new URL(appUrl ?? "");
  expect(target.pathname).toBe(`/${name}`);
  expect(target.username).toBe("np_private_app");
}

async function verifyApplicationRole() {
  client = new Client({ connectionString: appUrl });
  await client.connect();
  const identity = await client.query<{
    role: string;
    canCreateInPublicSchema: boolean;
    hasElevatedRoleAttributes: boolean;
    canDeleteMediaLeases: boolean;
    canDeleteVariants: boolean;
    canReadMediaLeases: boolean;
  }>(`SELECT current_user AS role,
    has_schema_privilege('public','CREATE') AS "canCreateInPublicSchema",
    has_table_privilege(current_user, 'public."MediaVariantLease"', 'DELETE') AS "canDeleteMediaLeases",
    has_table_privilege(current_user, 'public."MediaVariantLease"', 'SELECT') AS "canReadMediaLeases",
    has_table_privilege(current_user, 'public."MediaVariant"', 'DELETE') AS "canDeleteVariants",
    (rolsuper OR rolcreatedb OR rolcreaterole OR rolbypassrls) AS "hasElevatedRoleAttributes"
    FROM pg_roles WHERE rolname=current_user`);
  expect(identity.rows).toEqual([
    {
      role: "np_private_app",
      canCreateInPublicSchema: false,
      hasElevatedRoleAttributes: false,
      canDeleteMediaLeases: true,
      canDeleteVariants: true,
      canReadMediaLeases: true,
    },
  ]);
  await expect(
    client.query('ALTER TABLE "NPWorkingRevision" DISABLE TRIGGER ALL'),
  ).rejects.toMatchObject({ code: "42501" });
}

async function createRehearsalRecords() {
  await db.user.create({
    data: {
      id: authorId,
      email,
      name: "Private rehearsal author",
      roleId: "b04-author",
      accounts: {
        create: {
          provider: "credential",
          providerAccountId: authorId,
          password: await hash(password, 12),
        },
      },
    },
  });
  await db.taxonomy.create({
    data: { id: tagId, type: "TAG", name: "Rehearsal tag", slug: tagId },
  });
}

async function signInRehearsalAuthor() {
  const response = await http(
    "/api/auth/sign-in/email",
    "POST",
    { email, password },
    "",
  );
  expect(response.status).toBe(200);
  const sessionCookie =
    response.headers
      .getSetCookie()
      .find((value) => value.startsWith("better-auth.session_token="))
      ?.split(";")[0] ?? "";
  expect(sessionCookie.length).toBeGreaterThan(20);

  return sessionCookie;
}

export function usePrivateDraftRehearsal() {
  beforeAll(async () => {
    await verifyOwnerDatabase();
    await verifyApplicationRole();
    await createRehearsalRecords();
    previewStorageRoot = await mkdtemp(
      join(tmpdir(), "nextpress-private-preview-"),
    );
    process.env.MEDIA_STORAGE_ROOT = previewStorageRoot;
    await startApp("api", 49312);
    cookie = await signInRehearsalAuthor();
    await startApp("admin", 49311);
    await startApp("web", 49310);
  }, 120000);

  afterAll(async () => {
    const failures: unknown[] = [];

    for (const cleanup of [
      async () => (await browserLaunch)?.close(),
      stopRehearsalApps,
      async () => client?.end(),
      async () => db?.$disconnect(),
      async () => {
        if (previewStorageRoot) {
          await rm(previewStorageRoot, { recursive: true, force: true });
        }
      },
    ]) {
      try {
        await cleanup();
      } catch (error) {
        failures.push(error);
      }
    }

    if (originalMediaStorageRoot === undefined) {
      delete process.env.MEDIA_STORAGE_ROOT;
    } else {
      process.env.MEDIA_STORAGE_ROOT = originalMediaStorageRoot;
    }

    if (failures.length) {
      throw new AggregateError(failures, "Private rehearsal cleanup failed");
    }
  }, 60000);
}

export {
  ownerUrl,
  appUrl,
  adminOrigin,
  webOrigin,
  browserExpect,
  authorId,
  tagId,
  db,
  cookie,
  startApp,
  rehearsalAppDiagnostics,
  browserForRehearsal,
  http,
  httpFrom,
  seed,
  load,
  command,
  withUserRole,
  withPageAuthor,
  withTemporaryAppearance,
  signIn,
  configureBrowserPage,
  observePreviewSnapshots,
  captureBrowserErrors,
  browserDiagnostics,
};

export type RecoveryLocale = "en" | "hu";

// The Admin editor offers a saved private draft in a modal dialog. The title depends on whether the live record
// changed since the draft was saved; the buttons and the discard confirmation share the same wording.
const recoveryCopy = {
  en: {
    titles: [
      "Unsaved changes found",
      "Your draft is based on an older version",
    ],
    restore: "Restore my draft",
    useCurrent: "Use current version",
    discardTitle: "Discard saved draft?",
    discardConfirm: "Discard draft",
  },
  hu: {
    titles: [
      "Nem véglegesített módosítások",
      "A piszkozat egy korábbi verzión alapul",
    ],
    restore: "Piszkozat visszaállítása",
    useCurrent: "Aktuális verzió használata",
    discardTitle: "Elveti a mentett piszkozatot?",
    discardConfirm: "Piszkozat elvetése",
  },
} as const satisfies Record<RecoveryLocale, Record<string, unknown>>;

export function recoveryCopyFor(locale: RecoveryLocale) {
  return recoveryCopy[locale];
}

/** The recovery offer shown over the editor when a saved private draft is open. */
export function recoveryOffer(page: Page, locale: RecoveryLocale = "en") {
  const { titles } = recoveryCopyFor(locale);

  return page.getByRole("dialog", {
    name: new RegExp(`^(${titles.join("|")})$`),
  });
}

/** Restores the saved draft from the offer; the draft stays private and is not published. */
export async function restoreRecoveredDraft(
  page: Page,
  locale: RecoveryLocale = "en",
) {
  await recoveryOffer(page, locale)
    .getByRole("button", { name: recoveryCopyFor(locale).restore, exact: true })
    .click();
}

/** Chooses the current version from the offer and returns the discard confirmation for inspection. */
export async function chooseCurrentVersion(
  page: Page,
  locale: RecoveryLocale = "en",
) {
  const copy = recoveryCopyFor(locale);

  await recoveryOffer(page, locale)
    .getByRole("button", { name: copy.useCurrent, exact: true })
    .click();

  return page.getByRole("dialog", { name: copy.discardTitle, exact: true });
}

/** Chooses the current version and confirms the discard, which resets the draft to the live record. */
export async function discardRecoveredDraft(
  page: Page,
  locale: RecoveryLocale = "en",
) {
  const confirmation = await chooseCurrentVersion(page, locale);

  await confirmation
    .getByRole("button", {
      name: recoveryCopyFor(locale).discardConfirm,
      exact: true,
    })
    .click();
}
