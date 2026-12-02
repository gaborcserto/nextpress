import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, onTestFinished } from "vitest";

import {
  acquireOwnership,
  closeConnection,
  url,
  db,
  fence,
  persistence,
  backfill,
  execution,
  prefix,
  seed,
  connect,
  waitForBlockedGate,
  useLegacyFenceDatabase,
} from "./legacy-backfill-fence-fixtures";

describe.skipIf(!url)(
  "Legacy backfill operator execution and checkpoints",
  () => {
    useLegacyFenceDatabase();

    it("executes bounded deterministic batches and resumes from durable page checkpoints", async () => {
      const pages = await Promise.all([
        seed("execution-c"),
        seed("execution-a"),
        seed("execution-b"),
      ]);
      const options = { pageIds: pages.map((page) => page.id), batchSize: 1 };
      const before = await db.contentRevision.count();
      const preview = await execution.inspectLegacyExecution(db, options);
      expect(preview.every((row) => !row.completed && !row.blocked)).toBe(true);
      expect(await db.contentRevision.count()).toBe(before);
      const ownership = await acquireOwnership();

      try {
        const first = await execution.executeLegacyBatches(
          db,
          ownership,
          options,
        );
        expect(first).toMatchObject({ remaining: 2, complete: false });
        expect(first.results[0]?.pageId).toBe(prefix + "execution-a");
        const next = await execution.executeLegacyBatches(db, ownership, {
          ...options,
          maxBatches: 2,
        });
        expect(next).toMatchObject({ remaining: 0, complete: true });
        expect(
          await execution.executeLegacyBatches(db, ownership, options),
        ).toEqual({ results: [], remaining: 0, complete: true });
        expect(
          await db.contentMigrationCheckpoint.count({
            where: { pageId: { in: options.pageIds } },
          }),
        ).toBe(3);
      } finally {
        await fence.releaseBackfillOwnership(db, ownership);
      }
    });

    it("runs the operator CLI against the verified disposable database", async () => {
      const page = await seed("cli");
      const directory = mkdtempSync(join(tmpdir(), "nextpress-backfill-cli-"));
      onTestFinished(() => rmSync(directory, { recursive: true, force: true }));
      const cohortPath = join(directory, "cohort.json");
      const tokenPath = join(directory, "token.json");
      const ownership = await acquireOwnership();
      writeFileSync(
        cohortPath,
        JSON.stringify({ pageIds: [page.id], batchSize: 1 }),
      );
      writeFileSync(
        tokenPath,
        JSON.stringify({
          ...ownership,
          generation: ownership.generation.toString(),
        }),
      );

      try {
        for (const mode of ["dry-run", "execute"] as const) {
          const result = spawnSync(
            process.execPath,
            [
              "--conditions=react-server",
              "--import",
              "tsx",
              "scripts/legacy-backfill.ts",
              mode,
              cohortPath,
              tokenPath,
            ],
            {
              env: { ...process.env, NODE_ENV: "development" },
              encoding: "utf8",
              timeout: 20000,
            },
          );
          const diagnostic =
            result.stderr?.match(
              /BACKFILL_[A-Z_]+|ERR_MODULE_NOT_FOUND|MODULE_NOT_FOUND|SyntaxError|DATABASE_URL is not set/,
            )?.[0] ?? "UNKNOWN_CLI_BOOTSTRAP_FAILURE";
          expect(result.status, diagnostic).toBe(0);
          expect(result.stderr).toBe("");
          expect(result.stdout).not.toContain(page.content);

          if (mode === "execute") {
            expect(JSON.parse(result.stdout)).toMatchObject({
              complete: true,
              remaining: 0,
            });
          }
        }

        expect(
          await db.contentRevision.count({ where: { pageId: page.id } }),
        ).toBe(1);
      } finally {
        await fence.releaseBackfillOwnership(db, ownership);
      }
    }, 30000);

    it("rejects stale checkpoints before advancing another batch", async () => {
      const first = await seed("checkpoint-a");
      const second = await seed("checkpoint-b");
      const options = { pageIds: [first.id, second.id], batchSize: 1 };
      const ownership = await acquireOwnership();
      await execution.executeLegacyBatches(db, ownership, options);
      await fence.releaseBackfillOwnership(db, ownership);
      await db.page.update({
        where: { id: first.id },
        data: { title: "Legacy still owns SHADOW" },
      });
      const resumed = await acquireOwnership();

      try {
        await expect(
          execution.executeLegacyBatches(db, resumed, options),
        ).rejects.toMatchObject({ code: "BACKFILL_PREFLIGHT_CONFLICT" });
        expect(
          await db.contentRevision.count({ where: { pageId: second.id } }),
        ).toBe(0);
      } finally {
        await fence.releaseBackfillOwnership(db, resumed);
      }
    });

    it("recovers an interrupted execution without duplicating earlier page commits", async () => {
      const first = await seed("interrupted-a");
      const second = await seed("interrupted-b");
      const options = { pageIds: [first.id, second.id], batchSize: 2 };
      const ownership = await acquireOwnership();
      await db.$executeRawUnsafe(
        `CREATE FUNCTION b054_interrupt() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW."pageId"='b053-interrupted-b' THEN RAISE EXCEPTION 'synthetic interruption'; END IF; RETURN NEW; END $$`,
      );
      await db.$executeRawUnsafe(
        'CREATE TRIGGER b054_interrupt BEFORE INSERT ON "ContentMigrationCheckpoint" FOR EACH ROW EXECUTE FUNCTION b054_interrupt()',
      );

      try {
        await expect(
          execution.executeLegacyBatches(db, ownership, options),
        ).rejects.toMatchObject({ code: "BACKFILL_DATABASE_FAILURE" });
        expect(
          await db.contentMigrationCheckpoint.count({
            where: { pageId: first.id },
          }),
        ).toBe(1);
        expect(
          await db.contentRevision.count({ where: { pageId: second.id } }),
        ).toBe(0);
      } finally {
        await db.$executeRawUnsafe(
          'DROP TRIGGER b054_interrupt ON "ContentMigrationCheckpoint"',
        );
        await db.$executeRawUnsafe("DROP FUNCTION b054_interrupt()");
      }

      try {
        const result = await execution.executeLegacyBatches(
          db,
          ownership,
          options,
        );
        expect(result.complete).toBe(true);
        expect(result.results).toEqual([
          { pageId: second.id, state: "created" },
        ]);
        expect(
          await db.contentRevision.count({ where: { pageId: first.id } }),
        ).toBe(1);
      } finally {
        await fence.releaseBackfillOwnership(db, ownership);
      }
    });

    it("refuses an expired worker and resumes with a new generation after takeover", async () => {
      const page = await seed("execution-takeover");
      const ownership = await acquireOwnership();
      await db.$executeRaw`UPDATE "LegacyBackfillFence" SET "expiresAt"=clock_timestamp()-interval '1 second' WHERE id=1`;
      const options = { pageIds: [page.id] };
      await expect(
        execution.executeLegacyBatches(db, ownership, options),
      ).rejects.toMatchObject({ code: "BACKFILL_OWNERSHIP_LOST" });
      const next = await acquireOwnership();

      try {
        await expect(
          execution.executeLegacyBatches(db, ownership, options),
        ).rejects.toMatchObject({ code: "BACKFILL_OWNERSHIP_LOST" });
        expect(
          await execution.executeLegacyBatches(db, next, options),
        ).toMatchObject({ complete: true });
        expect(next.generation).toBeGreaterThan(ownership.generation);
      } finally {
        await fence.releaseBackfillOwnership(db, next);
      }
    });

    it("holds the fence when final cohort parity detects a concurrent editorial mutation", async () => {
      const first = await seed("final-parity-a");
      const second = await seed("final-parity-b");
      const ownership = await acquireOwnership();
      await db.$executeRawUnsafe(
        `CREATE FUNCTION b054_tamper() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW."pageId"='b053-final-parity-b' THEN PERFORM pg_advisory_xact_lock(71520260504::bigint); END IF; RETURN NEW; END $$`,
      );
      await db.$executeRawUnsafe(
        'CREATE TRIGGER b054_tamper BEFORE INSERT ON "ContentMigrationCheckpoint" FOR EACH ROW EXECUTE FUNCTION b054_tamper()',
      );
      const client = await connect();
      await client.query("SELECT pg_advisory_lock(71520260504::bigint)");
      const writing = execution.executeLegacyBatches(db, ownership, {
        pageIds: [first.id, second.id],
        batchSize: 2,
      });
      const observedWrite = writing.catch((error: unknown) => error);

      try {
        await waitForBlockedGate();
        await client.query(
          'UPDATE "ContentDraft" SET "draftVersion"=1 WHERE "pageId"=$1',
          [first.id],
        );
        await client.query("SELECT pg_advisory_unlock(71520260504::bigint)");
        await expect(writing).rejects.toMatchObject({
          code: "BACKFILL_FINAL_PARITY_FAILED",
        });
        expect(
          await db.contentMigrationCheckpoint.count({
            where: { pageId: { in: [first.id, second.id] } },
          }),
        ).toBe(2);
        await expect(
          client.query("UPDATE \"Page\" SET title='stale' WHERE id=$1", [
            first.id,
          ]),
        ).rejects.toMatchObject({ code: "P5501" });
      } finally {
        await client.query("SELECT pg_advisory_unlock(71520260504::bigint)");
        await observedWrite;
        await closeConnection(client);
        await db.$executeRawUnsafe(
          'DROP TRIGGER b054_tamper ON "ContentMigrationCheckpoint"',
        );
        await db.$executeRawUnsafe("DROP FUNCTION b054_tamper()");
        await fence.releaseBackfillOwnership(db, ownership);
      }
    });

    it("rejects invalid execution limits before database work", async () => {
      await expect(
        execution.executeLegacyBatches(
          db,
          { owner: "invalid", generation: 0n },
          { pageIds: ["unused"], batchSize: 101 },
        ),
      ).rejects.toMatchObject({ name: "ZodError" });
      await expect(
        execution.inspectLegacyExecution(db, { pageIds: [] }),
      ).rejects.toMatchObject({ name: "ZodError" });
    });

    it("stops a batch after ownership loss and resumes without duplicating its committed page", async () => {
      const first = await seed("batch-first");
      const second = await seed("batch-second");
      const old = await acquireOwnership();
      await persistence.persistFencedLegacyPage(db, first.id, old);
      await fence.releaseBackfillOwnership(db, old);
      const current = await acquireOwnership();

      try {
        await expect(
          backfill.backfillLegacyContent({
            db,
            ownership: old,
            pageIds: [second.id],
          }),
        ).rejects.toMatchObject({ code: "BACKFILL_OWNERSHIP_LOST" });
        expect(
          await db.contentRevision.count({ where: { pageId: second.id } }),
        ).toBe(0);
        expect(
          await backfill.backfillLegacyContent({
            db,
            ownership: current,
            pageIds: [first.id, second.id],
          }),
        ).toEqual([
          { pageId: first.id, state: "existing" },
          { pageId: second.id, state: "created" },
        ]);
      } finally {
        await fence.releaseBackfillOwnership(db, current);
      }
    });

    it("rolls back on lease expiry during persistence and retains earlier batch work", async () => {
      const first = await seed("expiry-first");
      const second = await seed("expiry-second");
      const ownership = await acquireOwnership();
      await persistence.persistFencedLegacyPage(db, first.id, ownership);
      await db.$executeRawUnsafe(
        `CREATE FUNCTION b053_expire() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW."pageId"='b053-expiry-second' THEN UPDATE "LegacyBackfillFence" SET "expiresAt"=clock_timestamp()-interval '1 second' WHERE id=1; END IF; RETURN NEW; END $$`,
      );
      await db.$executeRawUnsafe(
        `CREATE TRIGGER b053_expire BEFORE INSERT ON "ContentMigrationCheckpoint" FOR EACH ROW EXECUTE FUNCTION b053_expire()`,
      );

      try {
        await expect(
          persistence.persistFencedLegacyPage(db, second.id, ownership),
        ).rejects.toMatchObject({ code: "BACKFILL_OWNERSHIP_LOST" });
        expect(
          await db.contentRevision.count({ where: { pageId: second.id } }),
        ).toBe(0);
        expect(
          await db.contentRevision.count({ where: { pageId: first.id } }),
        ).toBe(1);
      } finally {
        await db.$executeRawUnsafe(
          `DROP TRIGGER b053_expire ON "ContentMigrationCheckpoint"`,
        );
        await db.$executeRawUnsafe(`DROP FUNCTION b053_expire()`);
      }

      try {
        await fence.renewBackfillOwnership(db, ownership);
        expect(
          await persistence.persistFencedLegacyPage(db, second.id, ownership),
        ).toBe("created");
      } finally {
        await fence.releaseBackfillOwnership(db, ownership);
      }
    });

    it("returns sanitized reference integrity diagnostics and rolls back before retry", async () => {
      const page = await seed("bad-reference");

      const media = await db.media.create({
        data: {
          id: prefix + "bad-reference-media",
          url: "/synthetic",
          mime: "image/png",
        },
      });
      await db.page.update({
        where: { id: page.id },
        data: { coverId: media.id },
      });
      const ownership = await acquireOwnership();
      await db.$executeRawUnsafe(
        `CREATE FUNCTION b053_bad_reference() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW."mediaId"='b053-nonexistent'; RETURN NEW; END $$`,
      );
      await db.$executeRawUnsafe(
        `CREATE TRIGGER b053_bad_reference BEFORE INSERT ON "ContentRevisionMedia" FOR EACH ROW EXECUTE FUNCTION b053_bad_reference()`,
      );

      try {
        await expect(
          persistence.persistFencedLegacyPage(db, page.id, ownership),
        ).rejects.toMatchObject({
          code: "REFERENCE_INTEGRITY_CONFLICT",
          message: "Legacy content backfill conflict",
        });
        expect(
          await db.contentRevision.count({ where: { pageId: page.id } }),
        ).toBe(0);
      } finally {
        await db.$executeRawUnsafe(
          `DROP TRIGGER b053_bad_reference ON "ContentRevisionMedia"`,
        );
        await db.$executeRawUnsafe(`DROP FUNCTION b053_bad_reference()`);
      }

      try {
        expect(
          await persistence.persistFencedLegacyPage(db, page.id, ownership),
        ).toBe("created");
      } finally {
        await fence.releaseBackfillOwnership(db, ownership);
      }
    });
  },
);
