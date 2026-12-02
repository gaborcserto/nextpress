import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";

import {
  prefix,
  actor,
  db,
  url,
  seed,
  command,
  loadDisposableWorkingAggregate,
  saveDisposableWorkingAggregate,
  useWorkingAggregateDatabase,
} from "./working-aggregate-fixtures";

describe.skipIf(!url)(
  "Private aggregate saves, replay and reference integrity",
  () => {
    useWorkingAggregateDatabase();

    it.each(["PAGE", "POST"] as const)(
      "saves and reloads private %s state without changing public eligibility or source bytes",
      async (type) => {
        const page = await seed(type);

        const saved = await saveDisposableWorkingAggregate(
          db,
          await command(page.id),
          actor,
        );
        expect(saved.version).toBe(1);
        expect(saved.aggregate.snapshot.fields).toMatchObject({
          title: "Private title",
          eventLocation: "Historical location",
          inHeaderMenu: true,
        });
        expect(
          await loadDisposableWorkingAggregate(db, page.id, actor),
        ).toEqual(saved);
        expect(await db.page.findUnique({ where: { id: page.id } })).toEqual(
          page,
        );
        expect(
          await db.contentEditorialState.findUnique({
            where: { pageId: page.id },
          }),
        ).toBeNull();
      },
    );

    it("replays identical requests and rejects request ID reuse", async () => {
      const page = await seed();
      const input = await command(page.id);
      const saved = await saveDisposableWorkingAggregate(db, input, actor);
      expect(await saveDisposableWorkingAggregate(db, input, actor)).toEqual(
        saved,
      );
      await expect(
        saveDisposableWorkingAggregate(
          db,
          {
            ...input,
            edit: { ...input.edit, patch: { title: "Other title" } },
          },
          actor,
        ),
      ).rejects.toThrow("REQUEST_REUSE_CONFLICT");
    });

    it("allows only one concurrent save from a shared draft version", async () => {
      const page = await seed();
      const input = await command(page.id);

      const results = await Promise.allSettled([
        saveDisposableWorkingAggregate(db, input, actor),
        saveDisposableWorkingAggregate(
          db,
          { ...input, requestId: randomUUID() },
          actor,
        ),
      ]);
      expect(
        results.filter((result) => result.status === "fulfilled"),
      ).toHaveLength(1);
      expect(
        (await loadDisposableWorkingAggregate(db, page.id, actor)).version,
      ).toBe(1);
    });

    it("rejects legacy scalar drift and unversioned relationship drift", async () => {
      const page = await seed();
      const input = await command(page.id);
      await saveDisposableWorkingAggregate(db, input, actor);
      await db.page.update({
        where: { id: page.id },
        data: { title: "Legacy change" },
      });
      await expect(
        saveDisposableWorkingAggregate(
          db,
          {
            ...input,
            requestId: randomUUID(),
            expectedDraftVersion: 1,
          },
          actor,
        ),
      ).rejects.toThrow();
      const other = await seed();
      const otherInput = await command(other.id);
      await saveDisposableWorkingAggregate(db, otherInput, actor);
      const tag = await db.taxonomy.create({
        data: {
          type: "TAG",
          name: "Tag",
          slug: `${prefix}-${randomUUID()}`,
        },
      });
      await db.pageOnTaxonomy.create({
        data: { pageId: other.id, taxonomyId: tag.id },
      });
      await expect(
        saveDisposableWorkingAggregate(
          db,
          {
            ...otherInput,
            requestId: randomUUID(),
            expectedDraftVersion: 1,
          },
          actor,
        ),
      ).rejects.toThrow();
    });

    it("rejects missing or incorrectly typed tag references without appending a revision", async () => {
      const page = await seed();
      const input = await command(page.id);
      await expect(
        saveDisposableWorkingAggregate(
          db,
          {
            ...input,
            edit: { ...input.edit, patch: { tagIds: ["missing"] } },
          },
          actor,
        ),
      ).rejects.toThrow("REFERENCE_CONFLICT");
      expect(
        (await loadDisposableWorkingAggregate(db, page.id, actor)).version,
      ).toBe(0);
    });

    it("retains reference integrity after commit", async () => {
      const page = await seed();

      const tag = await db.taxonomy.create({
        data: {
          type: "TAG",
          name: "Retained",
          slug: `${prefix}-${randomUUID()}`,
        },
      });

      const input = await command(page.id);
      await saveDisposableWorkingAggregate(
        db,
        {
          ...input,
          edit: { ...input.edit, patch: { tagIds: [tag.id] } },
        },
        actor,
      );
      await expect(
        db.taxonomy.delete({ where: { id: tag.id } }),
      ).rejects.toThrow();
    });

    it("replays duplicate concurrent requests exactly once", async () => {
      const page = await seed();
      const input = await command(page.id);

      const results = await Promise.all([
        saveDisposableWorkingAggregate(db, input, actor),
        saveDisposableWorkingAggregate(db, input, actor),
      ]);
      expect(results[0]).toEqual(results[1]);
      expect(
        await db.nPWorkingRevision.count({ where: { pageId: page.id } }),
      ).toBe(1);
    });

    it("rolls back a failure after revision insertion and reuses the uncommitted request safely", async () => {
      const page = await seed();

      const tag = await db.taxonomy.create({
        data: {
          type: "TAG",
          name: "Rollback",
          slug: `${prefix}-${randomUUID()}`,
        },
      });

      const input = await command(page.id);
      const candidate = {
        ...input,
        edit: { ...input.edit, patch: { tagIds: [tag.id] } },
      };
      await db.$executeRaw`CREATE FUNCTION np_fail_working_reference() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'injected reference failure'; END $$`;
      await db.$executeRaw`CREATE TRIGGER np_fail_working_reference BEFORE INSERT ON "NPWorkingTaxonomy" FOR EACH ROW EXECUTE FUNCTION np_fail_working_reference()`;

      try {
        await expect(
          saveDisposableWorkingAggregate(db, candidate, actor),
        ).rejects.toThrow();
        expect(
          await db.nPWorkingRevision.count({ where: { pageId: page.id } }),
        ).toBe(0);
        expect(await db.page.findUnique({ where: { id: page.id } })).toEqual(
          page,
        );
      } finally {
        await db.$executeRaw`DROP TRIGGER np_fail_working_reference ON "NPWorkingTaxonomy"`;
        await db.$executeRaw`DROP FUNCTION np_fail_working_reference()`;
      }

      const saved = await saveDisposableWorkingAggregate(db, candidate, actor);
      expect(saved.version).toBe(1);
      await expect(
        db.nPWorkingRevision.updateMany({
          where: { pageId: page.id },
          data: { version: 10 },
        }),
      ).rejects.toThrow();
      await expect(
        db.nPWorkingTaxonomy.deleteMany({ where: { targetId: tag.id } }),
      ).rejects.toThrow();
    });

    it("preserves historical fields, ordered media, raw documents and intent across repeated saves", async () => {
      const page = await seed();
      const parent = await seed();

      const category = await db.taxonomy.create({
        data: {
          type: "CATEGORY",
          name: "Historical category",
          slug: `${prefix}-${randomUUID()}`,
        },
      });

      const media = await db.media.create({
        data: { url: "/historical-media", mime: "image/png" },
      });
      const raw = '{ "version": 1, "blocks": [] }';
      await db.page.update({
        where: { id: page.id },
        data: {
          parentId: parent.id,
          listingKind: "EVENTS",
          listingTaxonomyId: category.id,
          registrationUrl: "legacy:value",
          eventStart: new Date("2019-01-01T00:00:00Z"),
          eventEnd: null,
          redirectTo: "/historical",
          coverId: media.id,
          pageDocument: raw,
          inFooterMenu: true,
        },
      });
      await db.pageOnTaxonomy.create({
        data: { pageId: page.id, taxonomyId: category.id },
      });
      await db.pageMedia.create({
        data: { pageId: page.id, mediaId: media.id, sort: 7 },
      });
      const before = await loadDisposableWorkingAggregate(db, page.id, actor);

      const first = await saveDisposableWorkingAggregate(
        db,
        {
          ...(await command(page.id)),
          edit: {
            expectedVersion: before.aggregate.baseVersion,
            expectedFingerprint: before.aggregate.baseFingerprint,
            patch: { title: "Private title" },
            publicationIntent: {
              action: "CHANGE",
              status: "DRAFT",
              publishedAt: null,
            },
          },
        },
        actor,
      );

      const second = await saveDisposableWorkingAggregate(
        db,
        await command(page.id),
        actor,
      );
      const { savedAt: firstTime, ...firstAggregate } = first.aggregate;
      const { savedAt: secondTime, ...secondAggregate } = second.aggregate;
      expect(second.version).toBe(2);
      expect(secondAggregate).toEqual(firstAggregate);
      expect(Date.parse(secondTime ?? "")).toBeGreaterThanOrEqual(
        Date.parse(firstTime ?? ""),
      );
      expect(second.aggregate.snapshot).toEqual({
        ...before.aggregate.snapshot,
        fields: { ...before.aggregate.snapshot.fields, title: "Private title" },
      });
      expect(second.aggregate.rawPageDocument).toBe(raw);
      expect(await loadDisposableWorkingAggregate(db, page.id, actor)).toEqual(
        second,
      );
      const source = await db.page.findUniqueOrThrow({
        where: { id: page.id },
      });
      expect(source.status).toBe("PUBLISHED");
      expect(source.publishedAt).toEqual(page.publishedAt);
      expect(source.title).toBe(page.title);
      await expect(
        db.media.delete({ where: { id: media.id } }),
      ).rejects.toThrow();
    });

    it("rejects stale fingerprints and ownership changes without leaking prior private work", async () => {
      const page = await seed();
      const input = await command(page.id);
      await expect(
        saveDisposableWorkingAggregate(
          db,
          {
            ...input,
            edit: { ...input.edit, expectedFingerprint: "0".repeat(64) },
          },
          actor,
        ),
      ).rejects.toThrow();
      await expect(
        saveDisposableWorkingAggregate(db, input, {
          id: "other",
          role: "AUTHOR",
        }),
      ).rejects.toThrow();
      expect(
        await db.nPWorkingRevision.count({ where: { pageId: page.id } }),
      ).toBe(0);
      await saveDisposableWorkingAggregate(db, input, actor);
      const user = await db.user.create({ data: { name: "New owner" } });
      await db.page.update({
        where: { id: page.id },
        data: { authorId: user.id },
      });
      await expect(
        loadDisposableWorkingAggregate(db, page.id, {
          id: user.id,
          role: "AUTHOR",
        }),
      ).rejects.toThrow("IDENTITY_CONFLICT");
      await expect(
        saveDisposableWorkingAggregate(db, input, actor),
      ).rejects.toThrow("REQUEST_REUSE_CONFLICT");
    });
  },
);
