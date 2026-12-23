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

describe.skipIf(!url)(
  "Private aggregate publication and scheduled releases",
  () => {
    useWorkingAggregateDatabase();

    it.each([
      ["PAGE", "title"],
      ["PAGE", "slug"],
      ["POST", "title"],
      ["POST", "slug"],
    ] as const)(
      "rejects invalid captured and restored %s publication %s",
      async (kind, field) => {
        const publisher = { id: randomUUID(), role: "ADMIN" as const };
        await db.user.create({
          data: { id: publisher.id, roleId: "b04-admin" },
        });
        const source = await seed(kind);

        try {
          await db.page.update({
            where: { id: source.id },
            data:
              field === "title"
                ? { title: "" }
                : { slug: `INVALID_${randomUUID()}` },
          });

          await saveDisposableWorkingAggregate(
            db,
            await publicationCommand(source.id),
            publisher,
          );

          for (const operation of ["PUBLISH", "SCHEDULE"]) {
            const input = await publicationCommand(source.id, operation);
            await expect(
              saveDisposableWorkingAggregate(
                db,
                {
                  ...input,
                  ...(operation === "SCHEDULE"
                    ? {
                        scheduledFor: new Date(
                          Date.now() + 60000,
                        ).toISOString(),
                      }
                    : {}),
                },
                publisher,
              ),
            ).rejects.toThrow();
          }

          await insertHistoricalSchedule(source.id, publisher);
          const { saveWorkingAggregate } =
            await import("../services/working-aggregate-persistence.server");
          await expect(
            saveWorkingAggregate(
              db,
              await publicationCommand(source.id, "EXECUTE"),
              publisher,
              {
                scheduledExecution: true,
              },
            ),
          ).rejects.toThrow();
          const valid = await publicationCommand(source.id);
          await saveDisposableWorkingAggregate(
            db,
            {
              ...valid,
              edit: {
                ...valid.edit,
                patch: { title: "Valid", slug: `valid-${randomUUID()}` },
              },
            },
            publisher,
          );
          await saveDisposableWorkingAggregate(
            db,
            {
              ...(await publicationCommand(source.id, "RESTORE")),
              restoreVersion: 1,
            },
            publisher,
          );
          const before = await db.page.findUniqueOrThrow({
            where: { id: source.id },
          });
          await expect(
            saveDisposableWorkingAggregate(
              db,
              await publicationCommand(source.id, "PUBLISH"),
              publisher,
            ),
          ).rejects.toThrow();
          expect(
            await db.page.findUniqueOrThrow({ where: { id: source.id } }),
          ).toEqual(before);
          expect(
            (await loadDisposableWorkingAggregate(db, source.id, publisher))
              .version,
          ).toBe(4);
          await saveDisposableWorkingAggregate(
            db,
            await publicationCommand(source.id, "CANCEL_SCHEDULE"),
            publisher,
          );
        } finally {
          await db.page.update({
            where: { id: source.id },
            data: { title: source.title, slug: source.slug },
          });
        }

        expect(
          await db.page.findUniqueOrThrow({ where: { id: source.id } }),
        ).toMatchObject({
          title: source.title,
          slug: source.slug,
          status: source.status,
        });
      },
    );

    it.each(["PAGE", "POST"] as const)(
      "publishes %s with replay, retained taxonomy and concurrent version checks",
      async (kind) => {
        const { publicationActor, source, tag, category } =
          await prepareTaggedPublication(kind);

        const publish = await publishRequest(source.id, "PUBLISH");

        const published = await saveDisposableWorkingAggregate(
          db,
          publish,
          publicationActor,
        );

        const live = await db.page.findUniqueOrThrow({
          where: { id: source.id },
        });
        expect(live).toMatchObject({
          title: "Private title",
          status: "PUBLISHED",
          eventLocation: source.eventLocation,
        });
        expect(live.publishedAt?.getTime()).toBeLessThanOrEqual(Date.now());
        expect(
          await db.pageOnTaxonomy.findMany({
            where: { pageId: source.id },
            orderBy: { taxonomyId: "asc" },
          }),
        ).toEqual(
          [tag.id, category.id]
            .sort()
            .map((taxonomyId) => ({ pageId: source.id, taxonomyId })),
        );
        expect(published.aggregate.receipt?.operation).toBe("PUBLISH");
        expect(
          await saveDisposableWorkingAggregate(db, publish, publicationActor),
        ).toEqual(published);
        await expect(
          saveDisposableWorkingAggregate(
            db,
            { ...publish, operation: "UNPUBLISH" },
            publicationActor,
          ),
        ).rejects.toThrow("REQUEST_REUSE_CONFLICT");
        const stale = { ...publish, requestId: randomUUID() };
        await expect(
          saveDisposableWorkingAggregate(db, stale, publicationActor),
        ).rejects.toThrow("DRAFT_VERSION_CONFLICT");
        const edit = await command(source.id);
        await saveDisposableWorkingAggregate(
          db,
          {
            ...edit,
            edit: { ...edit.edit, patch: { title: "Published changes" } },
          },
          publicationActor,
        );
        expect(
          (await db.page.findUniqueOrThrow({ where: { id: source.id } })).title,
        ).toBe("Private title");
        const concurrent = await publishRequest(source.id, "PUBLISH");

        const attempts = await Promise.allSettled([
          saveDisposableWorkingAggregate(db, concurrent, publicationActor),
          saveDisposableWorkingAggregate(
            db,
            { ...concurrent, requestId: randomUUID() },
            publicationActor,
          ),
        ]);
        expect(
          attempts.filter((result) => result.status === "fulfilled"),
        ).toHaveLength(1);
        expect(
          (await db.page.findUniqueOrThrow({ where: { id: source.id } }))
            .publishedAt,
        ).toEqual(live.publishedAt);
      },
      60000,
    );

    it("rolls publication back and refuses changed roles and source epochs", async () => {
      const publicationActor = {
        id: randomUUID(),
        role: "ADMIN" as const,
      };
      await db.user.create({
        data: { id: publicationActor.id, roleId: "b04-admin" },
      });
      const source = await seed();
      const other = await seed();
      const input = await command(source.id);
      await saveDisposableWorkingAggregate(
        db,
        { ...input, edit: { ...input.edit, patch: { slug: other.slug } } },
        publicationActor,
      );
      const next = await command(source.id);
      const publish = {
        ...next,
        operation: "PUBLISH",
        edit: { ...next.edit, patch: {} },
      };
      const before = await db.nPWorkingRevision.count({
        where: { pageId: source.id },
      });

      const revisionsBefore = await db.pageRevision.findMany({
        where: { pageId: source.id },
        orderBy: { id: "asc" },
      });
      await expect(
        saveDisposableWorkingAggregate(db, publish, publicationActor),
      ).rejects.toThrow();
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
        await db.nPWorkingRevision.count({ where: { pageId: source.id } }),
      ).toBe(before);
      await db.user.update({
        where: { id: publicationActor.id },
        data: { roleId: "b04-subscriber" },
      });
      await expect(
        saveDisposableWorkingAggregate(db, publish, publicationActor),
      ).rejects.toThrow();
      await db.user.update({
        where: { id: publicationActor.id },
        data: { roleId: "b04-admin" },
      });
      await db.page.update({
        where: { id: source.id },
        data: { title: "External source" },
      });
      await expect(
        saveDisposableWorkingAggregate(db, publish, publicationActor),
      ).rejects.toThrow("SOURCE_VERSION_CONFLICT");
    });
  },
);

async function publicationCommand(sourceId: string, operation?: string) {
  const input = await command(sourceId);

  return {
    ...input,
    ...(operation ? { operation } : {}),
    edit: { ...input.edit, patch: {} },
  };
}

// Emulates an immutable schedule accepted by the historical permissive writer.
async function insertHistoricalSchedule(
  sourceId: string,
  publisher: { id: string; role: "ADMIN" },
) {
  const captured = await loadDisposableWorkingAggregate(
    db,
    sourceId,
    publisher,
  );
  const historicalSchedule = {
    ...captured.aggregate,
    release: {
      id: randomUUID(),
      pinnedVersion: 1,
      actorId: publisher.id,
      actorRole: publisher.role,
      scheduledFor: new Date(Date.now() - 1000).toISOString(),
      state: "PENDING",
    },
  };
  await db.$executeRaw`INSERT INTO "NPWorkingRevision"
          (id, "pageId", version, "sourceVersion", "requestId", "requestHash", aggregate)
          VALUES (${randomUUID()}::uuid, ${sourceId}, 2, ${captured.sourceVersion}, ${randomUUID()}::uuid,
            'historical-fixture', ${JSON.stringify(historicalSchedule)}::jsonb)`;
}

async function prepareTaggedPublication(kind: "PAGE" | "POST") {
  const publicationActor = {
    id: randomUUID(),
    role: "ADMIN" as const,
  };
  await db.user.create({
    data: { id: publicationActor.id, roleId: "b04-admin" },
  });
  const source = await seed(kind);
  await db.page.update({
    where: { id: source.id },
    data: { status: "DRAFT" },
  });
  const tag = await db.taxonomy.create({
    data: { type: "TAG", name: "Publication tag", slug: randomUUID() },
  });

  const category = await db.taxonomy.create({
    data: {
      type: "CATEGORY",
      name: "Historical category",
      slug: randomUUID(),
    },
  });
  await db.pageOnTaxonomy.create({
    data: { pageId: source.id, taxonomyId: category.id },
  });
  const initial = await command(source.id);
  await saveDisposableWorkingAggregate(
    db,
    {
      ...initial,
      edit: {
        ...initial.edit,
        patch: { title: "Private title", tagIds: [tag.id] },
      },
    },
    publicationActor,
  );
  await expect(db.taxonomy.delete({ where: { id: tag.id } })).rejects.toThrow();
  expect(
    (await db.page.findUniqueOrThrow({ where: { id: source.id } })).title,
  ).toBe(source.title);

  return { publicationActor, source, tag, category };
}

async function publishRequest(sourceId: string, operation: string, extra = {}) {
  const input = await command(sourceId);

  return {
    ...input,
    ...(operation ? { operation } : {}),
    edit: { ...input.edit, patch: {} },
    ...extra,
  };
}
