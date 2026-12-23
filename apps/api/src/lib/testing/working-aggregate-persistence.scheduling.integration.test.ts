import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";

import {
  db,
  url,
  seed,
  command,
  loadDisposableWorkingAggregate,
  saveDisposableWorkingAggregate,
  useWorkingAggregateDatabase,
} from "./working-aggregate-fixtures";

describe.skipIf(!url)("Private aggregate scheduled release execution", () => {
  useWorkingAggregateDatabase();

  it("continues beyond a full refused cohort without discarding schedules", async () => {
    const blocked = { id: randomUUID(), role: "ADMIN" as const };
    const allowed = { id: randomUUID(), role: "ADMIN" as const };

    for (const publisher of [blocked, allowed]) {
      await db.user.create({
        data: { id: publisher.id, roleId: "b04-admin" },
      });
    }

    const ids: string[] = [];

    const { loadWorkingAggregate, saveWorkingAggregate } =
      await import("../services/working-aggregate-persistence.server");

    for (let batch = 0; batch < 4; batch++) {
      ids.push(
        ...(await Promise.all(
          Array.from({ length: 5 }, () => scheduleSourcePage(blocked)),
        )),
      );
    }

    const allowedId = await scheduleSourcePage(allowed);
    const [retryId] = ids;

    if (!retryId) {
      throw new Error("Missing refused schedule fixture");
    }

    await db.user.update({
      where: { id: blocked.id },
      data: { roleId: "b04-subscriber" },
    });
    await new Promise((done) => setTimeout(done, 1100));
    const { executeDuePrivateReleases } =
      await import("../services/private-release-executor.server");
    let result = await executeDuePrivateReleases(db);
    expect(result.results).toHaveLength(ids.length);
    expect(result.results.map(({ pageId }) => pageId).sort()).toEqual(
      [...ids].sort(),
    );
    expect(result.results.every(({ outcome }) => outcome === "refused")).toBe(
      true,
    );
    expect(result.nextCursor).not.toBeNull();

    for (let batch = 0; result.nextCursor && batch < 10; batch++) {
      result = await executeDuePrivateReleases(db, {
        after: result.nextCursor,
      });

      if (
        result.results.some(
          (row) => row.pageId === allowedId && row.outcome === "executed",
        )
      ) {
        break;
      }
    }

    expect(result.results).toContainEqual({
      pageId: allowedId,
      outcome: "executed",
    });
    expect(
      (await loadDisposableWorkingAggregate(db, retryId, blocked)).aggregate
        .release?.state,
    ).toBe("PENDING");
    // Restored privileges permit retry in a fresh sweep.
    await db.user.update({
      where: { id: blocked.id },
      data: { roleId: "b04-admin" },
    });
    const retry = await command(retryId);
    await saveWorkingAggregate(
      db,
      { ...retry, operation: "EXECUTE", edit: { ...retry.edit, patch: {} } },
      blocked,
      { scheduledExecution: true },
    );
    expect(
      (await loadDisposableWorkingAggregate(db, retryId, blocked)).aggregate
        .release?.state,
    ).toBe("EXECUTED");
    // Close only this test's remaining schedules through the supported lifecycle.
    await Promise.all(
      ids.slice(1).map(async (pageId) => {
        const current = await loadWorkingAggregate(db, pageId, blocked);
        await saveWorkingAggregate(
          db,
          {
            pageId,
            requestId: randomUUID(),
            operation: "CANCEL_SCHEDULE",
            expectedDraftVersion: current.version,
            expectedSourceVersion: current.sourceVersion,
            edit: {
              expectedVersion: current.aggregate.baseVersion,
              expectedFingerprint: current.aggregate.baseFingerprint,
              patch: {},
            },
          },
          blocked,
        );
      }),
    );
  });

  it("refuses scheduled execution after actor demotion, ownership and source changes", async ({
    onTestFinished,
  }) => {
    const owner = { id: randomUUID(), role: "AUTHOR" as const };
    await db.user.create({ data: { id: owner.id, roleId: "b04-author" } });
    const source = await seed();
    await db.page.update({
      where: { id: source.id },
      data: { authorId: owner.id },
    });
    const edit = await command(source.id);
    await saveDisposableWorkingAggregate(db, edit, owner);
    const input = await command(source.id);
    await saveDisposableWorkingAggregate(
      db,
      {
        ...input,
        operation: "SCHEDULE",
        scheduledFor: new Date(Date.now() + 1000).toISOString(),
        edit: { ...input.edit, patch: {} },
      },
      owner,
    );
    onTestFinished(async () => {
      await db.user.update({
        where: { id: owner.id },
        data: { roleId: "b04-author" },
      });
      await db.page.update({
        where: { id: source.id },
        data: { authorId: owner.id },
      });
      const { loadWorkingAggregate } =
        await import("../services/working-aggregate-persistence.server");

      const current = await loadWorkingAggregate(db, source.id, owner, {
        includeSourceMetadata: true,
      });

      const reset = await command(source.id);
      await saveDisposableWorkingAggregate(
        db,
        {
          ...reset,
          operation: "RESET",
          expectedSourceVersion: current.currentSourceVersion,
          edit: { ...reset.edit, patch: {} },
        },
        owner,
      );
      const cancel = await command(source.id);
      await saveDisposableWorkingAggregate(
        db,
        {
          ...cancel,
          operation: "CANCEL_SCHEDULE",
          edit: { ...cancel.edit, patch: {} },
        },
        owner,
      );
    });
    await new Promise((done) => setTimeout(done, 1100));
    const { executeDuePrivateReleases } =
      await import("../services/private-release-executor.server");

    const before = await db.page.findUniqueOrThrow({
      where: { id: source.id },
    });
    await db.user.update({
      where: { id: owner.id },
      data: { roleId: "b04-subscriber" },
    });
    expect((await executeDuePrivateReleases(db)).results).toContainEqual({
      pageId: source.id,
      outcome: "refused",
      code: "EXECUTION_REFUSED",
    });
    expect(
      await db.page.findUniqueOrThrow({ where: { id: source.id } }),
    ).toEqual(before);
    await db.user.update({
      where: { id: owner.id },
      data: { roleId: "b04-author" },
    });
    await db.page.update({
      where: { id: source.id },
      data: { authorId: null },
    });
    expect((await executeDuePrivateReleases(db)).results).toContainEqual({
      pageId: source.id,
      outcome: "refused",
      code: "EXECUTION_REFUSED",
    });
    await db.page.update({
      where: { id: source.id },
      data: { authorId: owner.id },
    });
    expect((await executeDuePrivateReleases(db)).results).toContainEqual({
      pageId: source.id,
      outcome: "refused",
      code: "SOURCE_VERSION_CONFLICT",
    });
  });

  it("retries an interrupted execution without exposing partial content or losing newer private edits", async () => {
    const publicationActor = { id: randomUUID(), role: "ADMIN" as const };
    await db.user.create({
      data: { id: publicationActor.id, roleId: "b04-admin" },
    });
    const source = await seed();
    const input = await command(source.id);
    await saveDisposableWorkingAggregate(db, input, publicationActor);
    const current = await command(source.id);
    await saveDisposableWorkingAggregate(
      db,
      {
        ...current,
        operation: "SCHEDULE",
        scheduledFor: new Date(Date.now() + 1000).toISOString(),
        edit: { ...current.edit, patch: {} },
      },
      publicationActor,
    );
    const later = await command(source.id);
    await saveDisposableWorkingAggregate(
      db,
      {
        ...later,
        edit: { ...later.edit, patch: { title: "Newer private edits" } },
      },
      publicationActor,
    );
    await new Promise((done) => setTimeout(done, 1100));
    const { executeDuePrivateReleases } =
      await import("../services/private-release-executor.server");

    const revisionsBefore = await db.pageRevision.findMany({
      where: { pageId: source.id },
      orderBy: { id: "asc" },
    });
    await db.$executeRaw`CREATE FUNCTION np_fail_publication() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'injected publication failure'; END $$`;
    await db.$executeRaw`CREATE TRIGGER np_fail_publication BEFORE INSERT ON "NPWorkingRevision" FOR EACH ROW EXECUTE FUNCTION np_fail_publication()`;

    try {
      expect((await executeDuePrivateReleases(db)).results).toContainEqual({
        pageId: source.id,
        outcome: "refused",
        code: "EXECUTION_REFUSED",
      });
      expect(
        await db.page.findUniqueOrThrow({ where: { id: source.id } }),
      ).toEqual(source);
      expect(
        await db.pageRevision.findMany({
          where: { pageId: source.id },
          orderBy: { id: "asc" },
        }),
      ).toEqual(revisionsBefore);
      expect(
        (await loadDisposableWorkingAggregate(db, source.id, publicationActor))
          .aggregate.release?.state,
      ).toBe("PENDING");
    } finally {
      await db.$executeRaw`DROP TRIGGER np_fail_publication ON "NPWorkingRevision"`;
      await db.$executeRaw`DROP FUNCTION np_fail_publication()`;
    }

    expect((await executeDuePrivateReleases(db)).results).toContainEqual({
      pageId: source.id,
      outcome: "executed",
    });
    expect(
      (await db.page.findUniqueOrThrow({ where: { id: source.id } })).title,
    ).toBe("Private title");
    const final = await loadDisposableWorkingAggregate(
      db,
      source.id,
      publicationActor,
    );
    expect(final.aggregate.snapshot.fields.title).toBe("Newer private edits");
    expect(final.aggregate.release?.state).toBe("EXECUTED");
    expect(
      await db.contentEditorialState.count({ where: { pageId: source.id } }),
    ).toBe(0);
  });

  it.each(["PAGE", "POST"] as const)(
    "cancels, unpublishes and executes durable %s schedules",
    async (kind) => {
      const publicationActor = { id: randomUUID(), role: "ADMIN" as const };
      await db.user.create({
        data: { id: publicationActor.id, roleId: "b04-admin" },
      });
      const source = await seed(kind);
      const edit = await command(source.id);
      await saveDisposableWorkingAggregate(
        db,
        {
          ...edit,
          edit: { ...edit.edit, patch: { title: "Published changes" } },
        },
        publicationActor,
      );

      await saveDisposableWorkingAggregate(
        db,
        await lifecycleRequest(source.id, "PUBLISH"),
        publicationActor,
      );
      const live = await db.page.findUniqueOrThrow({
        where: { id: source.id },
      });

      const beforeUnpublish = await db.pageRevision.count({
        where: { pageId: source.id },
      });

      const schedule = await lifecycleRequest(source.id, "SCHEDULE", {
        scheduledFor: new Date(Date.now() + 60000).toISOString(),
      });

      const scheduled = await saveDisposableWorkingAggregate(
        db,
        schedule,
        publicationActor,
      );
      expect(scheduled.aggregate.release?.state).toBe("PENDING");
      expect(
        (await db.page.findUniqueOrThrow({ where: { id: source.id } })).title,
      ).toBe("Published changes");
      const cancel = await lifecycleRequest(source.id, "CANCEL_SCHEDULE");

      const cancelled = await saveDisposableWorkingAggregate(
        db,
        cancel,
        publicationActor,
      );
      expect(cancelled.aggregate.release?.state).toBe("CANCELLED");
      expect(
        await saveDisposableWorkingAggregate(db, cancel, publicationActor),
      ).toEqual(cancelled);
      await saveDisposableWorkingAggregate(
        db,
        await lifecycleRequest(source.id, "SCHEDULE", {
          scheduledFor: new Date(Date.now() + 60000).toISOString(),
        }),
        publicationActor,
      );
      const unpublish = await lifecycleRequest(source.id, "UNPUBLISH");

      const unpublished = await saveDisposableWorkingAggregate(
        db,
        unpublish,
        publicationActor,
      );
      expect(unpublished.aggregate.release?.state).toBe("CANCELLED");
      const hidden = await db.page.findUniqueOrThrow({
        where: { id: source.id },
      });
      expect(hidden).toMatchObject({
        status: "DRAFT",
        title: "Published changes",
        publishedAt: live.publishedAt,
      });
      expect(
        await saveDisposableWorkingAggregate(db, unpublish, publicationActor),
      ).toEqual(unpublished);
      await expectDueScheduleExecutes(
        source.id,
        publicationActor,
        beforeUnpublish,
      );
    },
    60000,
  );
});

type Publisher = { id: string; role: "ADMIN" };

// Seeds a page, saves a draft and schedules its release for the given publisher.
async function scheduleSourcePage(publisher: Publisher) {
  const { loadWorkingAggregate, saveWorkingAggregate } =
    await import("../services/working-aggregate-persistence.server");
  const source = await seed();
  const current = await loadWorkingAggregate(db, source.id, publisher);

  const saved = await saveWorkingAggregate(
    db,
    {
      pageId: source.id,
      requestId: randomUUID(),
      expectedDraftVersion: current.version,
      expectedSourceVersion: current.sourceVersion,
      edit: {
        expectedVersion: current.aggregate.baseVersion,
        expectedFingerprint: current.aggregate.baseFingerprint,
        patch: { title: "Scheduled" },
      },
    },
    publisher,
  );
  await saveWorkingAggregate(
    db,
    {
      pageId: source.id,
      requestId: randomUUID(),
      expectedDraftVersion: saved.version,
      expectedSourceVersion: saved.sourceVersion,
      operation: "SCHEDULE",
      scheduledFor: new Date(Date.now() + 1000).toISOString(),
      edit: {
        expectedVersion: saved.aggregate.baseVersion,
        expectedFingerprint: saved.aggregate.baseFingerprint,
        patch: {},
      },
    },
    publisher,
  );

  return source.id;
}

async function lifecycleRequest(id: string, operation: string, extra = {}) {
  const input = await command(id);

  return {
    ...input,
    operation,
    edit: { ...input.edit, patch: {} },
    ...extra,
  };
}

async function expectDueScheduleExecutes(
  sourceId: string,
  publicationActor: Publisher,
  beforeUnpublish: number,
) {
  const due = await lifecycleRequest(sourceId, "SCHEDULE");
  await saveDisposableWorkingAggregate(
    db,
    { ...due, scheduledFor: new Date(Date.now() + 3000).toISOString() },
    publicationActor,
  );
  await new Promise((done) => setTimeout(done, 3100));
  const { executeDuePrivateReleases } =
    await import("../services/private-release-executor.server");

  const executions = await Promise.all([
    executeDuePrivateReleases(db),
    executeDuePrivateReleases(db),
  ]);
  expect(executions.flatMap((execution) => execution.results)).toContainEqual({
    pageId: sourceId,
    outcome: "executed",
  });
  const afterExecution = await db.page.findUniqueOrThrow({
    where: { id: sourceId },
  });
  expect(afterExecution.status).toBe("PUBLISHED");
  await executeDuePrivateReleases(db);
  expect(await db.page.findUniqueOrThrow({ where: { id: sourceId } })).toEqual(
    afterExecution,
  );
  expect(await db.pageRevision.count({ where: { pageId: sourceId } })).toBe(
    beforeUnpublish + 2,
  );
  const laterUnpublish = await saveDisposableWorkingAggregate(
    db,
    await lifecycleRequest(sourceId, "UNPUBLISH"),
    publicationActor,
  );
  expect(laterUnpublish.aggregate.release?.state).toBe("EXECUTED");
}
