import { Prisma } from "@nextpress/db/generated/prisma/client";
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";

import {
  actor,
  db,
  prefix,
  url,
  seed,
  command,
  saveDisposableWorkingAggregate,
  useWorkingAggregateDatabase,
} from "./working-aggregate-fixtures";

describe.skipIf(!url)("Private aggregate restore and reset history", () => {
  useWorkingAggregateDatabase();

  it.each(["PAGE", "POST"] as const)(
    "restores partial legacy %s history privately and rejects stale, foreign and unsupported commands",
    async (type) => {
      const page = await seed(type);

      const historical = await db.pageRevision.create({
        data: {
          pageId: page.id,
          title: "Legacy restored",
          slug: page.slug,
          content: "Original historical bytes",
          excerpt: null,
          layout: "STANDARD",
          pageDocument: '{ "version": 1, "blocks": [] }',
          workingVersion: 1,
          status: "DRAFT",
        },
      });

      const unsupported = await db.pageRevision.create({
        data: {
          ...historical,
          homepageComposition: historical.homepageComposition ?? Prisma.DbNull,
          taxonomies: historical.taxonomies ?? Prisma.DbNull,
          id: randomUUID(),
          pageDocument: '{"version":99,"blocks":[]}',
        },
      });

      const initial = await command(page.id);
      const restore = {
        ...initial,
        operation: "RESTORE_LEGACY",
        legacyRevisionId: historical.id,
        edit: { ...initial.edit, patch: {} },
      };
      const result = await saveDisposableWorkingAggregate(db, restore, actor);
      expect(result.aggregate.snapshot.fields).toMatchObject({
        title: historical.title,
        content: historical.content,
        layout: historical.layout,
        eventLocation: page.eventLocation,
        inHeaderMenu: page.inHeaderMenu,
      });
      expect(result.aggregate.rawPageDocument).toBe(historical.pageDocument);
      expect(result.aggregate.publicationIntent).toEqual({
        action: "PRESERVE",
      });
      expect(await saveDisposableWorkingAggregate(db, restore, actor)).toEqual(
        result,
      );
      await expect(
        saveDisposableWorkingAggregate(
          db,
          { ...restore, legacyRevisionId: unsupported.id },
          actor,
        ),
      ).rejects.toThrow("REQUEST_REUSE_CONFLICT");
      await expect(
        saveDisposableWorkingAggregate(
          db,
          { ...restore, requestId: randomUUID() },
          actor,
        ),
      ).rejects.toThrow("DRAFT_VERSION_CONFLICT");
      const latest = await command(page.id);
      const next = {
        ...latest,
        operation: "RESTORE_LEGACY",
        legacyRevisionId: unsupported.id,
        edit: { ...latest.edit, patch: {} },
      };
      await expect(
        saveDisposableWorkingAggregate(db, next, actor),
      ).rejects.toThrow("UNSUPPORTED_LEGACY_REVISION");
      await expect(
        saveDisposableWorkingAggregate(
          db,
          { ...next, legacyRevisionId: historical.id, restoreVersion: 1 },
          actor,
        ),
      ).rejects.toThrow("RESTORE_COMMAND_CONFLICT");
      await expectForeignRestoreRejected(type, historical);
      await expectLegacyHistory(page, historical);
      await db.page.update({
        where: { id: page.id },
        data: { title: "Source changed" },
      });
      await expect(
        saveDisposableWorkingAggregate(
          db,
          { ...next, legacyRevisionId: historical.id },
          actor,
        ),
      ).rejects.toThrow("SOURCE_VERSION_CONFLICT");
    },
    30000,
  );

  it.each(["PAGE", "POST"] as const)(
    "restores %s history privately with durable replay, retained fields and stale-token rejection",
    async (type) => {
      const page = await seed(type);

      const first = await saveDisposableWorkingAggregate(
        db,
        await command(page.id),
        actor,
      );

      const second = await command(page.id);
      await saveDisposableWorkingAggregate(
        db,
        {
          ...second,
          edit: { ...second.edit, patch: { title: "Later private title" } },
        },
        actor,
      );
      const latest = await command(page.id);
      const restore = {
        ...latest,
        operation: "RESTORE",
        restoreVersion: first.version,
        edit: { ...latest.edit, patch: {} },
      };
      const result = await saveDisposableWorkingAggregate(db, restore, actor);
      const { savedAt: originalTime, ...originalAggregate } = first.aggregate;
      const { savedAt: restoredTime, ...restoredAggregate } = result.aggregate;
      expect(result.version).toBe(3);
      expect(restoredAggregate).toEqual(originalAggregate);
      expect(Date.parse(restoredTime ?? "")).toBeGreaterThanOrEqual(
        Date.parse(originalTime ?? ""),
      );
      expect(await saveDisposableWorkingAggregate(db, restore, actor)).toEqual(
        result,
      );
      expect(
        await db.page.findUniqueOrThrow({ where: { id: page.id } }),
      ).toEqual(page);
      expect(
        await db.nPWorkingRevision.count({ where: { pageId: page.id } }),
      ).toBe(3);
      const { loadWorkingAggregate } =
        await import("../services/working-aggregate-persistence.server");
      expect(
        (
          await loadWorkingAggregate(db, page.id, actor, {
            includeSourceMetadata: true,
          })
        ).history,
      ).toEqual([
        { version: 3, title: "Private title" },
        { version: 2, title: "Later private title" },
        { version: 1, title: "Private title" },
      ]);
      await expect(
        saveDisposableWorkingAggregate(
          db,
          { ...restore, requestId: randomUUID() },
          actor,
        ),
      ).rejects.toThrow("DRAFT_VERSION_CONFLICT");
      await db.page.update({
        where: { id: page.id },
        data: { title: "External update" },
      });
      await expect(
        saveDisposableWorkingAggregate(
          db,
          {
            ...restore,
            requestId: randomUUID(),
            expectedDraftVersion: 3,
          },
          actor,
        ),
      ).rejects.toThrow("SOURCE_VERSION_CONFLICT");
    },
    // Each adapter call independently verifies Docker and database identity.
    // This end-to-end sequence includes nine such guarded calls.
    30000,
  );

  it("restores content with the current baseline and no historical publication intent after reset", async () => {
    const page = await seed();
    const initial = await command(page.id);

    const old = await saveDisposableWorkingAggregate(
      db,
      {
        ...initial,
        edit: {
          ...initial.edit,
          publicationIntent: { action: "CHANGE", status: "DRAFT" },
        },
      },
      actor,
    );
    await db.page.update({
      where: { id: page.id },
      data: { title: "New baseline", status: "DRAFT" },
    });
    const { loadWorkingAggregate } =
      await import("../services/working-aggregate-persistence.server");

    const drifted = await loadWorkingAggregate(db, page.id, actor, {
      includeSourceMetadata: true,
    });
    await saveDisposableWorkingAggregate(
      db,
      {
        ...initial,
        requestId: randomUUID(),
        operation: "RESET",
        expectedDraftVersion: old.version,
        expectedSourceVersion: drifted.currentSourceVersion,
        edit: { ...initial.edit, patch: {} },
      },
      actor,
    );
    const current = await command(page.id);
    const restore = {
      ...current,
      operation: "RESTORE",
      restoreVersion: 1,
      edit: { ...current.edit, patch: {} },
    };
    const restored = await saveDisposableWorkingAggregate(db, restore, actor);
    expect(restored.aggregate.snapshot).toEqual(old.aggregate.snapshot);
    expect(restored.aggregate.baseFingerprint).not.toBe(
      old.aggregate.baseFingerprint,
    );
    expect(restored.aggregate.publicState.status).toBe("DRAFT");
    expect(restored.aggregate.publicationIntent).toEqual({
      action: "PRESERVE",
    });
    expect(
      (await db.page.findUniqueOrThrow({ where: { id: page.id } })).title,
    ).toBe("New baseline");
  });

  it("rejects missing historical revisions and malformed restore commands without appending", async () => {
    const page = await seed();
    const input = await command(page.id);
    const restore = {
      ...input,
      operation: "RESTORE",
      restoreVersion: 99,
      edit: { ...input.edit, patch: {} },
    };
    await expect(
      saveDisposableWorkingAggregate(db, restore, actor),
    ).rejects.toThrow();
    await expect(
      saveDisposableWorkingAggregate(
        db,
        { ...restore, edit: input.edit },
        actor,
      ),
    ).rejects.toThrow("RESTORE_COMMAND_CONFLICT");
    await expect(
      saveDisposableWorkingAggregate(
        db,
        { ...input, restoreVersion: 1 },
        actor,
      ),
    ).rejects.toThrow("RESTORE_COMMAND_CONFLICT");
    expect(
      await db.nPWorkingRevision.count({ where: { pageId: page.id } }),
    ).toBe(0);
  });

  it("logically resets a private draft after source drift, retaining every revision and replay", async () => {
    const page = await seed();
    const original = await command(page.id);
    const saved = await saveDisposableWorkingAggregate(db, original, actor);
    await db.page.update({
      where: { id: page.id },
      data: { title: "New live source" },
    });
    const { loadWorkingAggregate } =
      await import("../services/working-aggregate-persistence.server");

    const latest = await loadWorkingAggregate(db, page.id, actor, {
      includeSourceMetadata: true,
    });
    const reset = {
      ...original,
      requestId: randomUUID(),
      operation: "RESET",
      expectedDraftVersion: latest.version,
      expectedSourceVersion: latest.currentSourceVersion,
      edit: {
        expectedVersion: latest.aggregate.baseVersion,
        expectedFingerprint: latest.aggregate.baseFingerprint,
        patch: {},
      },
    };
    const result = await saveDisposableWorkingAggregate(db, reset, actor);
    expect(result.aggregate.snapshot.fields.title).toBe("New live source");
    expect(result.version).toBe(saved.version + 1);
    expect(await saveDisposableWorkingAggregate(db, reset, actor)).toEqual(
      result,
    );
    expect(await saveDisposableWorkingAggregate(db, original, actor)).toEqual(
      saved,
    );
    expect(
      await db.nPWorkingRevision.count({ where: { pageId: page.id } }),
    ).toBe(2);
    expect(
      (await db.page.findUniqueOrThrow({ where: { id: page.id } })).title,
    ).toBe("New live source");
    await expect(
      saveDisposableWorkingAggregate(
        db,
        { ...reset, requestId: randomUUID() },
        actor,
      ),
    ).rejects.toThrow("DRAFT_VERSION_CONFLICT");
  });
  it("returns the published author display name in source metadata", async () => {
    const author = await db.user.create({
      data: { name: "Ada Editor", email: `${prefix}-author@example.invalid` },
    });

    const page = await db.page.create({
      data: {
        type: "POST",
        title: "Authored article",
        slug: `${prefix}-${randomUUID()}`,
        content: "Body",
        status: "PUBLISHED",
        publishedAt: new Date("2020-01-01T00:00:00Z"),
        layout: "STANDARD",
        authorId: author.id,
      },
    });

    const { loadWorkingAggregate } =
      await import("../services/working-aggregate-persistence.server");

    expect(
      (
        await loadWorkingAggregate(db, page.id, actor, {
          includeSourceMetadata: true,
        })
      ).authorName,
    ).toBe("Ada Editor");
  });
});

type LegacyRevision = Awaited<ReturnType<typeof db.pageRevision.create>>;
type SeededPage = Awaited<ReturnType<typeof seed>>;

async function expectForeignRestoreRejected(
  type: "PAGE" | "POST",
  historical: LegacyRevision,
) {
  const foreign = await seed(type);
  const foreignInput = await command(foreign.id);
  await expect(
    saveDisposableWorkingAggregate(
      db,
      {
        ...foreignInput,
        operation: "RESTORE_LEGACY",
        legacyRevisionId: historical.id,
        edit: { ...foreignInput.edit, patch: {} },
      },
      actor,
    ),
  ).rejects.toThrow();
}

async function expectLegacyHistory(
  page: SeededPage,
  historical: LegacyRevision,
) {
  const { loadWorkingAggregate } =
    await import("../services/working-aggregate-persistence.server");

  const restored = await db.pageRevision.findFirstOrThrow({
    where: { pageId: page.id, note: "RESTORE_LEGACY" },
  });
  expect(restored).toMatchObject({
    authorId: actor.id,
    title: historical.title,
  });
  expect(
    (
      await loadWorkingAggregate(db, page.id, actor, {
        includeSourceMetadata: true,
      })
    ).legacyHistory,
  ).toEqual([
    {
      id: restored.id,
      title: restored.title,
      createdAt: restored.createdAt.toISOString(),
    },
    {
      id: historical.id,
      title: historical.title,
      createdAt: historical.createdAt.toISOString(),
    },
  ]);
  expect(
    await db.pageRevision.findUnique({ where: { id: historical.id } }),
  ).toEqual(historical);
  expect(await db.page.findUnique({ where: { id: page.id } })).toEqual(page);
  expect(await db.nPWorkingRevision.count({ where: { pageId: page.id } })).toBe(
    1,
  );
}
