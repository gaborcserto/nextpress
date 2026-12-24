import { pageLayouts } from "@nextpress/shared/content";
import { DEFAULT_HOMEPAGE_SETTINGS } from "@nextpress/shared/homepage-settings";
import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";

import {
  command,
  db,
  loadDisposableWorkingAggregate,
  saveDisposableWorkingAggregate,
  url,
  useWorkingAggregateDatabase,
} from "./working-aggregate-fixtures";

import type { ContentActor } from "@/lib/auth/content-access";

// The Homepage keeps its layout and stays published through every private-draft save. Draft edits,
// the Homepage's own composition and restores remain available; only identity and unpublish paths
// are refused.
describe.skipIf(!url)("Private draft protections for the Homepage", () => {
  useWorkingAggregateDatabase();

  let homeId: string;
  let publisher: ContentActor;

  beforeAll(async () => {
    // Lifecycle commands take the publication lock, which requires a user whose database role is set.
    const publisherId = randomUUID();
    await db.user.create({ data: { id: publisherId, roleId: "b04-admin" } });
    publisher = { id: publisherId, role: "ADMIN" };
    // The Homepage comes from the supported initializer, the same path as installation.
    const { ensureSystemHomepage } =
      await import("@/lib/services/system-homepage");
    homeId = await ensureSystemHomepage();
    // Earlier suites may move the Homepage source after its last draft, so this suite starts from a reset draft
    // that observes the current source version.
    const fence = await db.nPContentFence.findUniqueOrThrow({
      where: { pageId: homeId },
      select: { version: true },
    });
    await saveDisposableWorkingAggregate(
      db,
      {
        ...(await command(homeId)),
        // A reset takes an empty patch, so the fixture title is not sent.
        edit: { ...(await command(homeId)).edit, patch: {} },
        expectedSourceVersion: fence.version,
        operation: "RESET",
      },
      publisher,
    );
  });

  async function draftCommand(
    overrides: {
      operation?: string;
      patch?: Record<string, unknown>;
      publicationIntent?: { action: "CHANGE"; status: "DRAFT" | "PUBLISHED" };
    } = {},
  ) {
    const input = await command(homeId);

    return {
      ...input,
      ...(overrides.operation ? { operation: overrides.operation } : {}),
      edit: {
        ...input.edit,
        patch: overrides.patch ?? {},
        ...(overrides.publicationIntent
          ? { publicationIntent: overrides.publicationIntent }
          : {}),
      },
    };
  }

  it("refuses an unpublish of the Homepage through a private-draft save", async () => {
    const input = await draftCommand({ operation: "UNPUBLISH" });

    await expect(
      saveDisposableWorkingAggregate(db, input, publisher),
    ).rejects.toThrow("PROTECTED_HOMEPAGE_STATUS");
  });

  it("refuses a draft publication change of the Homepage through a private-draft save", async () => {
    const input = await draftCommand({
      publicationIntent: { action: "CHANGE", status: "DRAFT" },
    });

    await expect(
      saveDisposableWorkingAggregate(db, input, publisher),
    ).rejects.toThrow("PROTECTED_HOMEPAGE_STATUS");
  });

  it("refuses a layout change of the Homepage through a private-draft save", async () => {
    const input = await draftCommand({
      patch: { layout: pageLayouts.standard },
    });

    await expect(
      saveDisposableWorkingAggregate(db, input, publisher),
    ).rejects.toThrow("IDENTITY_CONFLICT");
  });

  it("refuses to convert an ordinary page into the Homepage through a private-draft save", async () => {
    const page = await db.page.create({
      data: {
        type: "PAGE",
        layout: pageLayouts.standard,
        status: "PUBLISHED",
        publishedAt: new Date("2020-01-01T00:00:00Z"),
        title: "Ordinary page",
        content: "",
        slug: `ordinary-${randomUUID()}`,
      },
    });

    const input = await command(page.id);

    await expect(
      saveDisposableWorkingAggregate(
        db,
        {
          ...input,
          edit: {
            ...input.edit,
            patch: { layout: pageLayouts.home },
          },
        },
        publisher,
      ),
    ).rejects.toThrow("IDENTITY_CONFLICT");
    expect(
      (await db.page.findUniqueOrThrow({ where: { id: page.id } })).layout,
    ).toBe(pageLayouts.standard);
  });

  it("reports the references a working-draft publish removed from the Homepage", async () => {
    const draftStory = await db.page.create({
      data: {
        type: "POST",
        layout: pageLayouts.standard,
        status: "DRAFT",
        content: "",
        title: "Draft story",
        slug: `working-draft-story-${randomUUID()}`,
      },
    });
    await saveDisposableWorkingAggregate(
      db,
      await draftCommand({
        patch: {
          homepageComposition: {
            ...DEFAULT_HOMEPAGE_SETTINGS,
            featured: {
              ...DEFAULT_HOMEPAGE_SETTINGS.featured,
              enabled: true,
              postIds: [draftStory.id],
            },
          },
        },
      }),
      publisher,
    );

    const published = await saveDisposableWorkingAggregate(
      db,
      await draftCommand({ operation: "PUBLISH" }),
      publisher,
    );

    expect(published).toMatchObject({
      homepagePublication: { removedReferences: 1, baseFellBack: false },
    });
  });

  it("still saves an ordinary draft edit to the Homepage", async () => {
    const title = `Draft homepage ${Date.now()}`;
    const input = await draftCommand({ patch: { title } });

    await saveDisposableWorkingAggregate(db, input, publisher);

    const loaded = await loadDisposableWorkingAggregate(db, homeId, publisher);
    expect(loaded.aggregate.snapshot.fields.title).toBe(title);
    expect(
      (await db.page.findUniqueOrThrow({ where: { id: homeId } })).status,
    ).toBe("PUBLISHED");
  });
});
