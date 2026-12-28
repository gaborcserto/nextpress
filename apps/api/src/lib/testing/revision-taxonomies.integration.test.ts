import { Prisma } from "@nextpress/db/generated/prisma/client";
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";

import {
  db,
  url,
  seed,
  command,
  saveDisposableWorkingAggregate,
  useWorkingAggregateDatabase,
} from "./working-aggregate-fixtures";

type Assignments = { tagIds: string[]; categoryIds: string[] };

// Loaded lazily: the service modules create the Prisma client, which needs the database URL the guarded run provides.
async function services() {
  const [revisions, persistence] = await Promise.all([
    import("@/lib/services/revisions.server"),
    import("@/lib/services/working-aggregate-persistence.server"),
  ]);

  return {
    revisionAction: revisions.revisionAction,
    saveWorkingAggregate: persistence.saveWorkingAggregate,
  };
}

// Publication checks the acting user in the database, so each case provisions its own administrator.
async function adminActor() {
  const id = randomUUID();
  await db.user.create({ data: { id, roleId: "b04-admin" } });

  return { id, role: "ADMIN" as const };
}

describe.skipIf(!url)(
  "Tag and category assignments in revision history",
  () => {
    useWorkingAggregateDatabase();

    async function taxonomy(type: "TAG" | "CATEGORY") {
      return db.taxonomy.create({
        data: { type, name: `${type} ${randomUUID()}`, slug: randomUUID() },
      });
    }

    async function linked(pageId: string) {
      const links = await db.pageOnTaxonomy.findMany({ where: { pageId } });

      return links.map(({ taxonomyId }) => taxonomyId).sort();
    }

    async function link(pageId: string, ids: string[]) {
      await db.pageOnTaxonomy.createMany({
        data: ids.map((taxonomyId) => ({ pageId, taxonomyId })),
      });
    }

    // A legacy revision as the history stores it. `recorded` null is a revision that predates taxonomy history.
    async function legacyRevision(
      pageId: string,
      recorded: Assignments | null,
    ) {
      return db.pageRevision.create({
        data: {
          pageId,
          title: "Recorded title",
          slug: `recorded-${randomUUID()}`,
          content: "Recorded bytes",
          layout: "EVENT_PAGE",
          status: "DRAFT",
          workingVersion: 1,
          taxonomies: recorded ?? Prisma.DbNull,
        },
      });
    }

    // Restores the revision into the private draft, then publishes the draft through the supported command.
    async function restoreAndPublish(
      pageId: string,
      revisionId: string,
      publisher: Awaited<ReturnType<typeof adminActor>>,
    ) {
      const initial = await command(pageId);

      const restored = await saveDisposableWorkingAggregate(
        db,
        {
          ...initial,
          operation: "RESTORE_LEGACY",
          legacyRevisionId: revisionId,
          edit: { ...initial.edit, patch: {} },
        },
        publisher,
      );

      const publish = await command(pageId);
      await saveDisposableWorkingAggregate(
        db,
        {
          ...publish,
          operation: "PUBLISH",
          edit: { ...publish.edit, patch: {} },
        },
        publisher,
      );

      return restored;
    }

    it.each(["PAGE", "POST"] as const)(
      "restores recorded tags and categories together and publishes them (%s)",
      async (type) => {
        const publisher = await adminActor();
        const page = await seed(type);
        const [oldTag, oldCategory, newTag, newCategory] = [
          await taxonomy("TAG"),
          await taxonomy("CATEGORY"),
          await taxonomy("TAG"),
          await taxonomy("CATEGORY"),
        ];
        await link(page.id, [oldTag.id, oldCategory.id]);
        const revision = await legacyRevision(page.id, {
          tagIds: [newTag.id],
          categoryIds: [newCategory.id],
        });

        const restored = await restoreAndPublish(
          page.id,
          revision.id,
          publisher,
        );

        expect(restored.aggregate.snapshot.relationships).toMatchObject({
          tagIds: [newTag.id],
          categoryIds: [newCategory.id],
        });
        expect(await linked(page.id)).toEqual(
          [newTag.id, newCategory.id].sort(),
        );
        const latest = await db.pageRevision.findFirstOrThrow({
          where: { pageId: page.id, note: "PUBLISH" },
          orderBy: { createdAt: "desc" },
        });
        expect(latest.taxonomies).toEqual({
          tagIds: [newTag.id],
          categoryIds: [newCategory.id],
        });
      },
    );

    it("restores tags while the current categories stay when the record keeps them", async () => {
      const publisher = await adminActor();
      const page = await seed("POST");
      const [oldTag, category, newTag] = [
        await taxonomy("TAG"),
        await taxonomy("CATEGORY"),
        await taxonomy("TAG"),
      ];
      await link(page.id, [oldTag.id, category.id]);
      const revision = await legacyRevision(page.id, {
        tagIds: [newTag.id],
        categoryIds: [category.id],
      });

      await restoreAndPublish(page.id, revision.id, publisher);

      expect(await linked(page.id)).toEqual([newTag.id, category.id].sort());
    });

    it("restores categories while the current tags stay when the record keeps them", async () => {
      const publisher = await adminActor();
      const page = await seed("POST");
      const [tag, oldCategory, newCategory] = [
        await taxonomy("TAG"),
        await taxonomy("CATEGORY"),
        await taxonomy("CATEGORY"),
      ];
      await link(page.id, [tag.id, oldCategory.id]);
      const revision = await legacyRevision(page.id, {
        tagIds: [tag.id],
        categoryIds: [newCategory.id],
      });

      await restoreAndPublish(page.id, revision.id, publisher);

      expect(await linked(page.id)).toEqual([tag.id, newCategory.id].sort());
    });

    it("clears both lists when the revision recorded explicitly empty assignments", async () => {
      const publisher = await adminActor();
      const page = await seed("POST");
      const [tag, category] = [
        await taxonomy("TAG"),
        await taxonomy("CATEGORY"),
      ];
      await link(page.id, [tag.id, category.id]);
      const revision = await legacyRevision(page.id, {
        tagIds: [],
        categoryIds: [],
      });

      await restoreAndPublish(page.id, revision.id, publisher);

      expect(await linked(page.id)).toEqual([]);
    });

    it("keeps the current assignments when the revision predates taxonomy history", async () => {
      const publisher = await adminActor();
      const page = await seed("POST");
      const [tag, category] = [
        await taxonomy("TAG"),
        await taxonomy("CATEGORY"),
      ];
      await link(page.id, [tag.id, category.id]);
      const revision = await legacyRevision(page.id, null);

      await restoreAndPublish(page.id, revision.id, publisher);

      expect(await linked(page.id)).toEqual([tag.id, category.id].sort());
    });

    it("drops a recorded taxonomy that no longer exists, without recreating it", async () => {
      const publisher = await adminActor();
      const page = await seed("POST");
      const [kept, deleted] = [await taxonomy("TAG"), await taxonomy("TAG")];
      await db.taxonomy.delete({ where: { id: deleted.id } });
      const revision = await legacyRevision(page.id, {
        tagIds: [kept.id, deleted.id],
        categoryIds: [],
      });

      const restored = await restoreAndPublish(page.id, revision.id, publisher);

      expect(restored.aggregate.snapshot.relationships.tagIds).toEqual([
        kept.id,
      ]);
      expect(await linked(page.id)).toEqual([kept.id]);
      expect(await db.taxonomy.count({ where: { id: deleted.id } })).toBe(0);
      expect(
        (
          await db.pageRevision.findUniqueOrThrow({
            where: { id: revision.id },
          })
        ).taxonomies,
      ).toEqual({ tagIds: [kept.id, deleted.id].sort(), categoryIds: [] });
    });

    it("publishes a legacy revision with its recorded assignments", async () => {
      const publisher = await adminActor();
      const page = await seed("POST");
      const [oldTag, newTag, newCategory] = [
        await taxonomy("TAG"),
        await taxonomy("TAG"),
        await taxonomy("CATEGORY"),
      ];
      await link(page.id, [oldTag.id]);
      const revision = await legacyRevision(page.id, {
        tagIds: [newTag.id],
        categoryIds: [newCategory.id],
      });

      const current = await db.page.findUniqueOrThrow({
        where: { id: page.id },
      });

      await (
        await services()
      ).revisionAction(
        page.id,
        {
          expectedVersion: current.workingVersion,
          revisionId: revision.id,
          action: "publish",
        },
        publisher,
      );

      expect(await linked(page.id)).toEqual([newTag.id, newCategory.id].sort());
      const published = await db.pageRevision.findFirstOrThrow({
        where: { pageId: page.id, note: "publish" },
        orderBy: { createdAt: "desc" },
      });
      expect(published.taxonomies).toEqual({
        tagIds: [newTag.id],
        categoryIds: [newCategory.id],
      } satisfies Assignments);
    });

    it("schedules and executes a release of a restored draft with its restored assignments", async () => {
      const publisher = await adminActor();
      const page = await seed("POST");
      const [oldTag, newTag] = [await taxonomy("TAG"), await taxonomy("TAG")];
      await link(page.id, [oldTag.id]);
      const revision = await legacyRevision(page.id, {
        tagIds: [newTag.id],
        categoryIds: [],
      });

      const initial = await command(page.id);
      await saveDisposableWorkingAggregate(
        db,
        {
          ...initial,
          operation: "RESTORE_LEGACY",
          legacyRevisionId: revision.id,
          edit: { ...initial.edit, patch: {} },
        },
        publisher,
      );

      const scheduled = await command(page.id);
      await saveDisposableWorkingAggregate(
        db,
        {
          ...scheduled,
          operation: "SCHEDULE",
          scheduledFor: new Date(Date.now() + 1000).toISOString(),
          edit: { ...scheduled.edit, patch: {} },
        },
        publisher,
      );
      // The release must be due before the scheduled execution runs; the wait covers the one-second schedule.
      await new Promise((resolve) => setTimeout(resolve, 1100));

      const due = await command(page.id);

      const executed = await (
        await services()
      ).saveWorkingAggregate(
        db,
        { ...due, operation: "EXECUTE", edit: { ...due.edit, patch: {} } },
        publisher,
        { scheduledExecution: true },
      );

      expect(executed.aggregate.release?.state).toBe("EXECUTED");
      expect(await linked(page.id)).toEqual([newTag.id]);
    });
  },
);
