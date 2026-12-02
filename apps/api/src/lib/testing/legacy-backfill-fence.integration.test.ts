import { describe, expect, it } from "vitest";

import {
  acquireOwnership,
  closeConnection,
  url,
  db,
  fence,
  persistence,
  backfill,
  prefix,
  seed,
  connect,
  waitForBlockedGate,
  useLegacyFenceDatabase,
} from "./legacy-backfill-fence-fixtures";

describe.skipIf(!url)("Legacy backfill SQL writer fences", () => {
  useLegacyFenceDatabase();

  it("drains an in-flight legacy writer before capturing and preserves public data", async () => {
    const page = await seed("drain");
    const client = await connect();
    await client.query("BEGIN");
    await client.query('UPDATE "Page" SET title = $1 WHERE id = $2', [
      "Committed legacy change",
      page.id,
    ]);
    const acquiring = acquireOwnership();
    const observedAcquisition = acquiring.catch((error: unknown) => error);

    try {
      await waitForBlockedGate();
      await client.query("COMMIT");
      const ownership = await acquiring;

      try {
        expect(
          await persistence.persistFencedLegacyPage(db, page.id, ownership),
        ).toBe("created");
        const current = await db.page.findUniqueOrThrow({
          where: { id: page.id },
        });
        expect(current).toEqual({ ...page, title: "Committed legacy change" });
        expect(
          (await backfill.reconcileLegacyContent(db)).records.find(
            (row) => row.id === page.id,
          ),
        ).toMatchObject({ issues: [] });
      } finally {
        await fence.releaseBackfillOwnership(db, ownership);
      }
    } finally {
      try {
        await client.query("ROLLBACK");
      } finally {
        await closeConnection(client);
        await observedAcquisition;
      }
    }
  });

  it.each([
    [
      "page creation",
      "INSERT INTO \"Page\" (id,type,slug,title,content,\"updatedAt\") VALUES ('b053-new','PAGE','b053-new','new','',now())",
    ],
    [
      "scalar update",
      "UPDATE \"Page\" SET title='changed' WHERE id='b053-writers'",
    ],
    [
      "publication",
      "UPDATE \"Page\" SET status='DRAFT',\"publishedAt\"=NULL WHERE id='b053-writers'",
    ],
    ["slug", "UPDATE \"Page\" SET slug='changed' WHERE id='b053-writers'"],
    [
      "revision creation",
      "INSERT INTO \"PageRevision\" (id,\"pageId\",title,slug,content,layout,status,\"createdAt\") VALUES ('b053-r','b053-writers','t','s','','STANDARD','DRAFT',now())",
    ],
    ["revision mutation", "UPDATE \"PageRevision\" SET note='changed'"],
    ["revision deletion", 'DELETE FROM "PageRevision"'],
    ["page deletion", "DELETE FROM \"Page\" WHERE id='b053-writers'"],
    [
      "taxonomy link creation",
      'INSERT INTO "PageOnTaxonomy" ("pageId","taxonomyId") VALUES (\'b053-writers\',\'b053-tag\')',
    ],
    [
      "taxonomy link deletion",
      'DELETE FROM "PageOnTaxonomy" WHERE "pageId"=\'b053-writers\'',
    ],
    ["gallery mutation", 'UPDATE "PageMedia" SET sort=sort+1'],
    [
      "media creation",
      "INSERT INTO \"Media\" (id,url,mime) VALUES ('b053-new-media','/synthetic','image/png')",
    ],
    [
      "media update",
      "UPDATE \"Media\" SET url='/changed' WHERE id='b053-media'",
    ],
    ["media deletion", "DELETE FROM \"Media\" WHERE id='b053-media'"],
    [
      "taxonomy mutation",
      "UPDATE \"Taxonomy\" SET name='changed' WHERE id='b053-tag'",
    ],
    ["taxonomy deletion", "DELETE FROM \"Taxonomy\" WHERE id='b053-tag'"],
    ["actor deletion", "DELETE FROM \"User\" WHERE id='b053-absent'"],
    ["truncate", 'TRUNCATE "PageOnTaxonomy"'],
  ])("rejects concurrent %s using database triggers", async (_name, sql) => {
    // Statement guards intentionally fire even when a mutation matches zero rows.
    const ownership = await acquireOwnership();
    const client = await connect();

    try {
      await expect(client.query(sql)).rejects.toMatchObject({
        code: "P5501",
        message: "BACKFILL_WRITER_HELD",
      });
    } finally {
      await closeConnection(client);
      await fence.releaseBackfillOwnership(db, ownership);
    }
  });

  it("protects targets after import and allows ordinary writers after explicit release", async () => {
    const page = await seed("references");

    const media = await db.media.create({
      data: { id: prefix + "target", url: "/synthetic", mime: "image/png" },
    });
    await db.page.update({
      where: { id: page.id },
      data: { coverId: media.id },
    });
    const ownership = await acquireOwnership();
    const client = await connect();

    try {
      await persistence.persistFencedLegacyPage(db, page.id, ownership);
      await expect(
        client.query('DELETE FROM "Media" WHERE id=$1', [media.id]),
      ).rejects.toMatchObject({ code: "P5501" });
    } finally {
      await fence.releaseBackfillOwnership(db, ownership);
    }

    try {
      await expect(
        client.query('DELETE FROM "Media" WHERE id=$1', [media.id]),
      ).rejects.toMatchObject({ code: "23001" });
      await db.page.update({
        where: { id: page.id },
        data: { title: "Writer resumed" },
      });
      expect(
        (await backfill.reconcileLegacyContent(db)).records.find(
          (row) => row.id === page.id,
        )?.state,
      ).toBe("conflict");
    } finally {
      await closeConnection(client);
    }
  });

  it("prevents ownership release from overtaking an in-flight page commit", async () => {
    const page = await seed("commit-barrier");
    const ownership = await acquireOwnership();
    const blocker = await connect();
    await blocker.query("SELECT pg_advisory_lock(71520260504::bigint)");
    await db.$executeRawUnsafe(
      `CREATE FUNCTION b053_pause() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW."pageId"='b053-commit-barrier' THEN PERFORM pg_advisory_xact_lock(71520260504::bigint); END IF; RETURN NEW; END $$`,
    );
    await db.$executeRawUnsafe(
      `CREATE TRIGGER b053_pause BEFORE INSERT ON "ContentMigrationCheckpoint" FOR EACH ROW EXECUTE FUNCTION b053_pause()`,
    );
    const writing = persistence.persistFencedLegacyPage(db, page.id, ownership);
    const observedWrite = writing.catch((error: unknown) => error);
    let releasing: Promise<void> | undefined;

    try {
      await waitForBlockedGate();
      releasing = fence.releaseBackfillOwnership(db, ownership);

      await waitForBlockedGate(2);

      await blocker.query("SELECT pg_advisory_unlock(71520260504::bigint)");
      expect(await writing).toBe("created");
      await releasing;
      await expect(
        persistence.persistFencedLegacyPage(db, page.id, ownership),
      ).rejects.toMatchObject({ code: "BACKFILL_OWNERSHIP_LOST" });
    } finally {
      await blocker.query("SELECT pg_advisory_unlock(71520260504::bigint)");
      await observedWrite;

      if (releasing) {
        await releasing;
      } else {
        await fence.releaseBackfillOwnership(db, ownership);
      }

      await closeConnection(blocker);
      await db.$executeRawUnsafe(
        `DROP TRIGGER b053_pause ON "ContentMigrationCheckpoint"`,
      );
      await db.$executeRawUnsafe(`DROP FUNCTION b053_pause()`);
    }
  });
});
