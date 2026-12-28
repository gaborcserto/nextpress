import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { describe, expect, it } from "vitest";

import { withVacatedHomepageSlot } from "./homepage-slot";
import {
  prefix,
  actor,
  db,
  url,
  seed,
  command,
  saveDisposableWorkingAggregate,
  useWorkingAggregateDatabase,
} from "./working-aggregate-fixtures";

describe.skipIf(!url)("Private aggregate database writer coordination", () => {
  useWorkingAggregateDatabase();

  it("reserves the Homepage slot across concurrent writes regardless of publication status", () =>
    withVacatedHomepageSlot(db, async () => {
      const records = await Promise.all([seed(), seed()]);
      const recordIds = records.map(({ id }) => id);

      const assignHomepage = (id: string) =>
        db.page.update({ where: { id }, data: { layout: "HOME" } });

      try {
        const results = await Promise.allSettled(recordIds.map(assignHomepage));

        const selected = await db.page.findMany({
          where: { id: { in: recordIds }, layout: "HOME" },
        });

        expect(results.map(({ status }) => status).sort()).toEqual([
          "fulfilled",
          "rejected",
        ]);
        expect(selected).toHaveLength(1);
        const [active] = selected;
        const replacement = records.find(({ id }) => id !== active?.id);

        if (!active || !replacement) {
          throw new Error("Expected one active homepage and one replacement");
        }

        await db.page.update({
          where: { id: active.id },
          data: { status: "DRAFT" },
        });
        await expect(assignHomepage(replacement.id)).rejects.toBeDefined();
      } finally {
        // Restore the seeded records before the vacated Homepage slot is restored.
        await Promise.all(
          records.map(({ id, layout, status }) =>
            db.page.update({ where: { id }, data: { layout, status } }),
          ),
        );
      }

      for (const record of records) {
        expect(
          await db.page.findUniqueOrThrow({ where: { id: record.id } }),
        ).toMatchObject({
          layout: record.layout,
          status: record.status,
        });
      }
    }));

  it("fences old writers in another process without globally blocking other content", async () => {
    const page = await seed();
    const other = await seed();
    const client = new Client({ connectionString: url });
    await client.connect();

    try {
      await client.query("BEGIN");
      await client.query(
        'SELECT version FROM "NPContentFence" WHERE "pageId" = $1 FOR UPDATE',
        [page.id],
      );
      const child = spawn(
        process.execPath,
        [
          "--input-type=module",
          "-e",
          `
        import pg from 'pg';
        const client = new pg.Client({connectionString: process.env.NEXTPRESS_CONTENT_TEST_DATABASE_URL});
        await client.connect();
        try {
          await client.query('UPDATE "Page" SET title = $1 WHERE id = $2', ['Unsafe old writer', process.env.NP_TEST_PAGE_ID]);
          process.exitCode = 2;
        } catch (error) {
          process.stdout.write(error.code);
        } finally { await client.end(); }
      `,
        ],
        {
          env: { ...process.env, NP_TEST_PAGE_ID: page.id },
          stdio: ["ignore", "pipe", "pipe"],
        },
      );
      let output = "";
      child.stdout.on("data", (chunk: Buffer) => {
        output += chunk.toString();
      });
      const code = await new Promise<number | null>((resolve, reject) => {
        child.once("error", reject);
        child.once("exit", resolve);
      });
      expect(code).toBe(0);
      expect(output).toBe("55P03");
      await db.page.update({
        where: { id: other.id },
        data: { title: "Independent writer" },
      });
      expect(
        (await db.page.findUniqueOrThrow({ where: { id: page.id } })).title,
      ).toBe(page.title);
    } finally {
      await client.query("ROLLBACK");
      await client.end();
    }
  });

  it("rejects a reverse Page lock immediately rather than forming a deadlock", async () => {
    const page = await seed();
    const input = await command(page.id);
    const client = new Client({ connectionString: url });
    await client.connect();

    try {
      await client.query("BEGIN");
      await client.query('SELECT id FROM "Page" WHERE id = $1 FOR UPDATE', [
        page.id,
      ]);
      await expect(
        saveDisposableWorkingAggregate(db, input, actor),
      ).rejects.toThrow("TRANSACTION_RETRY_REQUIRED");
    } finally {
      await client.query("ROLLBACK");
      await client.end();
    }

    expect(
      await saveDisposableWorkingAggregate(db, input, actor),
    ).toMatchObject({ version: 1 });
  });

  it("rejects deletion held during a save and allows a retry after rollback", async () => {
    const page = await seed();

    const tag = await db.taxonomy.create({
      data: {
        type: "TAG",
        name: "Racing",
        slug: `${prefix}-${randomUUID()}`,
      },
    });

    const input = await command(page.id);
    input.edit.patch = { title: "Private title", ...{ tagIds: [tag.id] } };
    const client = new Client({ connectionString: url });
    await client.connect();

    try {
      await client.query("BEGIN");
      await client.query('DELETE FROM "Taxonomy" WHERE id = $1', [tag.id]);
      await expect(
        saveDisposableWorkingAggregate(db, input, actor),
      ).rejects.toThrow("TRANSACTION_RETRY_REQUIRED");
      expect(
        await db.nPWorkingRevision.count({ where: { pageId: page.id } }),
      ).toBe(0);
    } finally {
      await client.query("ROLLBACK");
      await client.end();
    }

    await saveDisposableWorkingAggregate(db, input, actor);
    await expect(
      db.taxonomy.update({
        where: { id: tag.id },
        data: { type: "CATEGORY" },
      }),
    ).rejects.toThrow();
  });

  it("coordinates standalone tag writes and advances the legacy token", async () => {
    const { setTaxonomyLinks } = await import("../repos/tagRepo");
    const page = await seed();
    const input = await command(page.id);
    const client = new Client({ connectionString: url });
    await client.connect();

    try {
      await client.query("BEGIN");
      await client.query(
        'SELECT version FROM "NPContentFence" WHERE "pageId" = $1 FOR UPDATE',
        [page.id],
      );
      await expect(
        setTaxonomyLinks(page.id, "TAG", [], undefined, actor),
      ).rejects.toThrow();
    } finally {
      await client.query("ROLLBACK");
      await client.end();
    }

    await setTaxonomyLinks(page.id, "TAG", [], undefined, actor);
    expect(
      (await db.page.findUniqueOrThrow({ where: { id: page.id } }))
        .workingVersion,
    ).toBe(page.workingVersion + 1);
    await expect(
      saveDisposableWorkingAggregate(db, input, actor),
    ).rejects.toThrow("SOURCE_VERSION_CONFLICT");
  });

  it("admits one revision or live update from a shared base", async () => {
    const { updatePageWithTaxonomies } =
      await import("../repos/page-aggregate");
    const { saveRevision } = await import("../services/revisions.server");
    const page = await seed();

    const results = await Promise.allSettled([
      updatePageWithTaxonomies(
        { id: page.id, type: "PAGE", actor },
        { expectedVersion: 0, title: "Live edit" },
      ),
      saveRevision(
        page.id,
        {
          expectedVersion: 0,
          title: "Revision",
          slug: page.slug,
          excerpt: "",
          content: "",
          layout: "EVENT_PAGE",
          pageDocument: null,
        },
        actor,
      ),
    ]);
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    expect(
      (await db.page.findUniqueOrThrow({ where: { id: page.id } }))
        .workingVersion,
    ).toBe(1);
  });

  it("fences gallery writes and media deletion cascades with the content token", async () => {
    const page = await seed();

    const media = await db.media.create({
      data: { url: "/gallery-media", mime: "image/png" },
    });
    await db.pageMedia.create({
      data: { pageId: page.id, mediaId: media.id, sort: 2 },
    });
    const input = await command(page.id);
    const client = new Client({ connectionString: url });
    await client.connect();

    try {
      await client.query("BEGIN");
      await client.query(
        'SELECT version FROM "NPContentFence" WHERE "pageId" = $1 FOR UPDATE',
        [page.id],
      );
      await expect(
        db.pageMedia.update({
          where: { pageId_mediaId: { pageId: page.id, mediaId: media.id } },
          data: { sort: 9 },
        }),
      ).rejects.toThrow();
      await expect(
        db.media.delete({ where: { id: media.id } }),
      ).rejects.toThrow();
    } finally {
      await client.query("ROLLBACK");
      await client.end();
    }

    await db.pageMedia.update({
      where: { pageId_mediaId: { pageId: page.id, mediaId: media.id } },
      data: { sort: 9 },
    });
    await expect(
      saveDisposableWorkingAggregate(db, input, actor),
    ).rejects.toThrow("SOURCE_VERSION_CONFLICT");
  });

  it("holds taxonomy classification stable for standalone tag assignment", async () => {
    const { setTaxonomyLinks } = await import("../repos/tagRepo");
    const page = await seed();

    const tag = await db.taxonomy.create({
      data: {
        type: "TAG",
        name: "Changing type",
        slug: `${prefix}-${randomUUID()}`,
      },
    });
    const client = new Client({ connectionString: url });
    await client.connect();

    try {
      await client.query("BEGIN");
      await client.query(
        `UPDATE "Taxonomy" SET type = 'CATEGORY' WHERE id = $1`,
        [tag.id],
      );
      await expect(
        setTaxonomyLinks(page.id, "TAG", [tag.id], undefined, actor),
      ).rejects.toThrow();
      expect(
        await db.pageOnTaxonomy.count({ where: { pageId: page.id } }),
      ).toBe(0);
    } finally {
      await client.query("ROLLBACK");
      await client.end();
    }

    await setTaxonomyLinks(page.id, "TAG", [tag.id], undefined, actor);
    expect(
      await db.pageOnTaxonomy.count({
        where: { pageId: page.id, taxonomyId: tag.id },
      }),
    ).toBe(1);
  });

  it("fails closed when writer coordination is disabled", async () => {
    const page = await seed();
    const input = await command(page.id);
    await db.$executeRaw`ALTER TABLE "PageMedia" DISABLE TRIGGER private_source_mutation`;

    try {
      await expect(
        saveDisposableWorkingAggregate(db, input, actor),
      ).rejects.toThrow("WRITER_FENCE_UNAVAILABLE");
    } finally {
      await db.$executeRaw`ALTER TABLE "PageMedia" ENABLE ALWAYS TRIGGER private_source_mutation`;
    }

    await expect(
      saveDisposableWorkingAggregate(db, input, actor),
    ).resolves.toMatchObject({ version: 1 });
  });

  it("fences taxonomy reclassification even when the private patch removes that tag", async () => {
    const page = await seed();

    const tag = await db.taxonomy.create({
      data: {
        type: "TAG",
        name: "Reclassified",
        slug: `${prefix}-${randomUUID()}`,
      },
    });
    await db.pageOnTaxonomy.create({
      data: { pageId: page.id, taxonomyId: tag.id },
    });
    const input = await command(page.id);
    const client = new Client({ connectionString: url });
    await client.connect();

    try {
      await client.query("BEGIN");
      await client.query(
        'SELECT version FROM "NPContentFence" WHERE "pageId" = $1 FOR UPDATE',
        [page.id],
      );
      await expect(
        db.taxonomy.update({
          where: { id: tag.id },
          data: { type: "CATEGORY" },
        }),
      ).rejects.toThrow();
    } finally {
      await client.query("ROLLBACK");
      await client.end();
    }

    await db.taxonomy.update({
      where: { id: tag.id },
      data: { type: "CATEGORY" },
    });
    await expect(
      saveDisposableWorkingAggregate(
        db,
        { ...input, edit: { ...input.edit, patch: { tagIds: [] } } },
        actor,
      ),
    ).rejects.toThrow("SOURCE_VERSION_CONFLICT");
  });
});
