import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Client } from "pg";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { disposableDatabaseName } from "../testing/disposable-database";
import { verifyDisposableDatabase } from "../testing/docker-database";

const ownerUrl = process.env.NEXTPRESS_CONTENT_TEST_DATABASE_URL ?? "";
const runtimeUrl = ownerUrl.replace("b04_runtime", "np_media_app");

describe.skipIf(!ownerUrl || !runtimeUrl)(
  "bounded media variant backfill with restricted PostgreSQL",
  () => {
    let owner: Client;
    let root: string;
    let ownerPrisma: typeof import("@nextpress/db/src/client").prisma;
    let mediaStorage: typeof import("./media-storage.server").mediaStorage;
    let derivativeStorage: typeof import("./media-storage.server").derivativeStorage;
    let createDerivativeKey: typeof import("./media-storage.server").createDerivativeKey;
    const mediaIds: string[] = [];

    async function createImage(
      idPrefix: string,
      bytes: Buffer,
      mime = "image/png",
    ) {
      const id = `${idPrefix}-${randomUUID()}`;
      const key = `${randomUUID()}.png`;
      mediaIds.push(id);
      await mediaStorage.put(key, bytes);
      await owner.query(
        `INSERT INTO "Media" (id,url,key,mime,size)
         VALUES ($1,$2,$3,$4,$5)`,
        [id, `/media/${id}`, key, mime, bytes.length],
      );

      return { id, key };
    }

    function runCli(args: string[] = []) {
      const result = spawnSync(
        process.execPath,
        ["--import", "tsx", "scripts/media-variant-backfill.ts", ...args],
        {
          cwd: process.cwd(),
          env: {
            ...process.env,
            DATABASE_URL: runtimeUrl,
            MEDIA_STORAGE_ROOT: root,
            NEXTPRESS_BACKFILL_DATABASE_ROLE: "np_media_app",
          },
          encoding: "utf8",
          timeout: 120_000,
          maxBuffer: 2 * 1024 * 1024,
        },
      );

      return result;
    }

    function backfillArgs(
      options: { cursor?: string; maxItems?: number; batchSize?: number } = {},
    ) {
      const database = process.env.NEXTPRESS_BACKFILL_DATABASE_NAME;
      const cluster = process.env.NEXTPRESS_BACKFILL_CLUSTER_ID;

      if (!database || !cluster) {
        throw new Error("Guarded backfill identity was not configured");
      }

      return [
        `--target-database=${database}`,
        `--target-cluster=${cluster}`,
        `--batch-size=${options.batchSize ?? 10}`,
        `--max-items=${options.maxItems ?? 50}`,
        ...(options.cursor ? [`--cursor=${options.cursor}`] : []),
      ];
    }

    function outputEvents(output: string) {
      return output
        .trim()
        .split(/\r?\n/)
        .filter((line) => line.startsWith("{"))
        .map((line) => JSON.parse(line) as Record<string, unknown>);
    }

    async function imageBytes() {
      return sharp({
        create: {
          width: 420,
          height: 210,
          channels: 3,
          background: "navy",
        },
      })
        .png()
        .toBuffer();
    }

    beforeAll(async () => {
      const dbModule = await import("@nextpress/db/src/client");
      ownerPrisma = dbModule.prisma;
      const database = disposableDatabaseName(
        ownerUrl,
        process.env.DATABASE_URL,
        "content",
      );
      await verifyDisposableDatabase(database, dbModule.prisma);
      owner = new Client({ connectionString: ownerUrl });
      await owner.connect();
      root = await mkdtemp(
        path.join(tmpdir(), "nextpress-media-backfill-integration-"),
      );
      vi.stubEnv("MEDIA_STORAGE_ROOT", root);
      const storage = await import("./media-storage.server");
      mediaStorage = storage.mediaStorage;
      derivativeStorage = storage.derivativeStorage;
      createDerivativeKey = storage.createDerivativeKey;
    });

    afterAll(async () => {
      const failures: unknown[] = [];

      if (owner) {
        for (const id of mediaIds) {
          for (const statement of [
            `DELETE FROM "MediaVariantAttemptFile" WHERE "mediaId" = $1`,
            `DELETE FROM "MediaVariantLease" WHERE "mediaId" = $1`,
            `DELETE FROM "MediaVariant" WHERE "mediaId" = $1`,
            `DELETE FROM "Media" WHERE id = $1`,
          ]) {
            try {
              await owner.query(statement, [id]);
            } catch (error) {
              failures.push(error);
            }
          }
        }

        try {
          await owner.end();
        } catch (error) {
          failures.push(error);
        }
      }

      if (ownerPrisma) {
        try {
          await ownerPrisma.$disconnect();
        } catch (error) {
          failures.push(error);
        }
      }

      if (root) {
        try {
          await rm(root, { recursive: true, force: true });
        } catch (error) {
          failures.push(error);
        }
      }

      vi.unstubAllEnvs();

      if (failures.length) {
        throw new AggregateError(failures, "Media backfill cleanup failed");
      }
    });

    it("resumes bounded pages and reuses valid current derivatives", async () => {
      const source = await imageBytes();
      const startCursor = "000_backfill";
      const documentId = `000_backfill-0-${randomUUID()}`;
      mediaIds.push(documentId);
      await owner.query(
        `INSERT INTO "Media" (id,url,key,mime)
         VALUES ($1,$2,$3,'application/pdf')`,
        [documentId, `/media/${documentId}`, `${randomUUID()}.pdf`],
      );
      const firstImage = await createImage("000_backfill-a", source);
      const secondImage = await createImage("000_backfill-b", source);
      const thirdImage = await createImage("000_backfill-c", source);

      const first = runCli(
        backfillArgs({
          cursor: Buffer.from(startCursor, "utf8").toString("base64url"),
          batchSize: 2,
          maxItems: 2,
        }),
      );
      const firstEvents = outputEvents(first.stdout);
      const firstSummary = firstEvents.find(
        ({ event }) => event === "media_variant_backfill_complete",
      );

      expect(first.error).toBeUndefined();
      expect(first.status, `${first.stdout}\n${first.stderr}`).toBe(0);
      expect(firstSummary).toMatchObject({
        status: "limited",
        scanned: 2,
        counts: { successful: 1, skipped: 1 },
      });

      const firstCursor = String(firstSummary?.nextCursor);
      expect(Buffer.from(firstCursor, "base64url").toString("utf8")).toBe(
        firstImage.id,
      );
      expect(
        await owner.query(
          `SELECT count(*)::int AS count FROM "MediaVariant" WHERE "mediaId"=$1`,
          [firstImage.id],
        ),
      ).toMatchObject({ rows: [{ count: 2 }] });

      const resumed = runCli(
        backfillArgs({ cursor: firstCursor, maxItems: 2 }),
      );
      const resumedSummary = outputEvents(resumed.stdout).find(
        ({ event }) => event === "media_variant_backfill_complete",
      );

      expect(resumed.error).toBeUndefined();
      expect(resumed.status, `${resumed.stdout}\n${resumed.stderr}`).toBe(0);
      expect(resumedSummary).toMatchObject({
        scanned: 2,
        counts: { successful: 2 },
      });

      const originalKeys = await owner.query(
        `SELECT "mediaId",key FROM "MediaVariant"
         WHERE "mediaId" = ANY($1::text[]) ORDER BY "mediaId",variant`,
        [[firstImage.id, secondImage.id, thirdImage.id]],
      );

      const repeated = runCli(
        backfillArgs({
          cursor: Buffer.from(startCursor, "utf8").toString("base64url"),
          maxItems: 4,
        }),
      );
      const repeatedSummary = outputEvents(repeated.stdout).find(
        ({ event }) => event === "media_variant_backfill_complete",
      );

      expect(repeated.error).toBeUndefined();
      expect(repeated.status, `${repeated.stdout}\n${repeated.stderr}`).toBe(0);
      expect(repeatedSummary).toMatchObject({
        scanned: 4,
        counts: { successful: 3, skipped: 1 },
      });
      expect(
        await owner.query(
          `SELECT "mediaId",key FROM "MediaVariant"
           WHERE "mediaId" = ANY($1::text[]) ORDER BY "mediaId",variant`,
          [[firstImage.id, secondImage.id, thirdImage.id]],
        ),
      ).toEqual(originalKeys);
    }, 30_000);

    it("returns a retry cursor for active ownership and permanently unsupported input", async () => {
      const startCursor = "000_backfill_retry";
      const invalid = await createImage(
        "000_backfill_retry-a",
        Buffer.from("not a supported image"),
      );

      const waiting = await createImage(
        "000_backfill_retry-b",
        await imageBytes(),
      );

      const token = randomUUID();
      await owner.query(
        `INSERT INTO "MediaVariantLease" ("mediaId",token,"expiresAt")
         VALUES ($1,$2,timezone('UTC',clock_timestamp()) + interval '2 minutes')`,
        [waiting.id, token],
      );

      const result = runCli(
        backfillArgs({
          cursor: Buffer.from(startCursor, "utf8").toString("base64url"),
          maxItems: 10,
        }),
      );
      const summary = outputEvents(result.stdout).find(
        ({ event }) => event === "media_variant_backfill_complete",
      );

      expect(result.error).toBeUndefined();
      expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(2);
      expect(summary).toMatchObject({
        counts: { retryable: 1, unsupported: 1 },
      });

      const retryCursor = String(summary?.retryCursor);
      expect(Buffer.from(retryCursor, "base64url").toString("utf8")).toBe(
        invalid.id,
      );
      await owner.query(`DELETE FROM "MediaVariantLease" WHERE "mediaId"=$1`, [
        waiting.id,
      ]);

      const retried = runCli(
        backfillArgs({ cursor: retryCursor, maxItems: 1 }),
      );
      const retrySummary = outputEvents(retried.stdout).find(
        ({ event }) => event === "media_variant_backfill_complete",
      );

      expect(retried.error).toBeUndefined();
      expect(retried.status, `${retried.stdout}\n${retried.stderr}`).toBe(0);
      expect(retrySummary).toMatchObject({
        counts: { successful: 1 },
      });
    }, 30_000);

    it("replaces changed-source variants and leaves obsolete cleanup to reconciliation", async () => {
      const source = await imageBytes();
      const media = await createImage("000_backfill_source", source);
      const previousSource = `${randomUUID()}.png`;
      const staleKey = createDerivativeKey(
        media.id,
        previousSource,
        "thumbnail",
        1,
      );
      const obsoleteKey = createDerivativeKey(media.id, media.key, "small", 99);
      const token = randomUUID();
      await derivativeStorage.put(staleKey, Buffer.from("stale"));
      await derivativeStorage.put(obsoleteKey, Buffer.from("obsolete"));
      await owner.query(
        `INSERT INTO "MediaVariant"
          ("mediaId",variant,version,"sourceKey",width,height,format,mime,size,key)
         VALUES
          ($1,'thumbnail',1,$2,160,80,'webp','image/webp',5,$3),
          ($1,'small',99,$4,320,160,'webp','image/webp',8,$5)`,
        [media.id, previousSource, staleKey, media.key, obsoleteKey],
      );
      await owner.query(
        `INSERT INTO "MediaVariantAttemptFile" (key,"mediaId",token)
         VALUES ($1,$2,$3),($4,$2,$3)`,
        [staleKey, media.id, token, obsoleteKey],
      );

      const generated = runCli(
        backfillArgs({
          cursor: Buffer.from("000_backfill_source", "utf8").toString(
            "base64url",
          ),
          maxItems: 1,
        }),
      );
      const generatedSummary = outputEvents(generated.stdout).find(
        ({ event }) => event === "media_variant_backfill_complete",
      );

      expect(generated.error).toBeUndefined();
      expect(generated.status).toBe(0);
      expect(generatedSummary).toMatchObject({
        scanned: 1,
        counts: { successful: 1 },
      });

      const currentThumbnail = await owner.query(
        `SELECT "sourceKey",key FROM "MediaVariant"
         WHERE "mediaId"=$1 AND variant='thumbnail' AND version=1`,
        [media.id],
      );
      expect(currentThumbnail.rows[0]?.sourceKey).toBe(media.key);
      expect(currentThumbnail.rows[0]?.key).not.toBe(staleKey);

      const { reconcileVariantMetadata } =
        await import("./media-variant-metadata-reconciliation.server");

      const retired = await reconcileVariantMetadata({
        batchSize: 1,
        cursor: obsoleteKey.slice(0, -1),
      });
      expect(retired.items).toContainEqual({
        key: obsoleteKey,
        status: "retired",
      });
      expect(await derivativeStorage.exists(obsoleteKey)).toBe(true);

      const { reconcileVariantAttempts } =
        await import("./media-variant-reconciliation.server");

      const staleCleanup = await reconcileVariantAttempts({
        batchSize: 200,
        cursor: [staleKey, obsoleteKey].sort()[0]?.slice(0, -1),
      });
      expect(staleCleanup.items).toContainEqual({
        key: staleKey,
        status: "cleaned",
      });
      expect(staleCleanup.items).toContainEqual({
        key: obsoleteKey,
        status: "cleaned",
      });
      expect(await derivativeStorage.exists(staleKey)).toBe(false);
      expect(await derivativeStorage.exists(obsoleteKey)).toBe(false);
    }, 30_000);

    it("verifies least-privilege runtime access without schema or migration ownership", async () => {
      const runtime = new Client({ connectionString: runtimeUrl });
      await runtime.connect();

      try {
        const result = await runtime.query<{
          role: string;
          canCreate: boolean;
          canReadMigrations: boolean;
          canInsertVariant: boolean;
          canLockMedia: boolean;
        }>(`
          SELECT
            current_user AS role,
            has_schema_privilege(current_user, 'public', 'CREATE') AS "canCreate",
            has_table_privilege(current_user, 'public."_prisma_migrations"', 'SELECT') AS "canReadMigrations",
            has_table_privilege(current_user, 'public."MediaVariant"', 'INSERT') AS "canInsertVariant",
            has_column_privilege(current_user, 'public."Media"', 'id', 'UPDATE') AS "canLockMedia"
        `);

        expect(result.rows[0]).toEqual({
          role: "np_media_app",
          canCreate: false,
          canReadMigrations: false,
          canInsertVariant: true,
          canLockMedia: true,
        });
      } finally {
        await runtime.end();
      }
    });

    it("refuses a mismatched cluster before generating derivatives", async () => {
      const media = await createImage(
        "000_backfill_target",
        await imageBytes(),
      );

      const args = backfillArgs({ maxItems: 1 }).map((arg) =>
        arg.startsWith("--target-cluster=") ? "--target-cluster=0" : arg,
      );

      const result = runCli(args);

      expect(result.status).toBe(1);
      expect(result.stderr).toContain("BACKFILL_IDENTITY_MISMATCH");
      expect(result.stdout).not.toContain("media_variant_backfill_progress");
      expect(
        await owner.query(
          `SELECT count(*)::int AS count FROM "MediaVariant" WHERE "mediaId"=$1`,
          [media.id],
        ),
      ).toMatchObject({ rows: [{ count: 0 }] });
    }, 30_000);
  },
);
