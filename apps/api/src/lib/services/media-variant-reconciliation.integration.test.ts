import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { disposableDatabaseName } from "../testing/disposable-database";
import { verifyDisposableDatabase } from "../testing/docker-database";

const url = process.env.NEXTPRESS_CONTENT_TEST_DATABASE_URL;

describe.skipIf(!url)(
  "derivative reconciliation with disposable PostgreSQL",
  () => {
    let db: typeof import("@nextpress/db/src/client").prisma;
    let root: string;
    const mediaIds: string[] = [];

    async function createMedia(mediaId: string, sourceKey: string) {
      mediaIds.push(mediaId);
      await db.media.create({
        data: {
          id: mediaId,
          key: sourceKey,
          mime: "image/png",
          url: `/media/${mediaId}`,
        },
      });
    }

    beforeAll(async () => {
      const name = disposableDatabaseName(
        url,
        process.env.DATABASE_URL,
        "content",
      );
      db = (await import("@nextpress/db/src/client")).prisma;
      await verifyDisposableDatabase(name, db);
      root = await mkdtemp(
        path.join(tmpdir(), "nextpress-reconcile-integration-"),
      );
      vi.stubEnv("MEDIA_STORAGE_ROOT", root);
    });

    afterAll(async () => {
      const failures: unknown[] = [];
      vi.unstubAllEnvs();

      if (db) {
        for (const mediaId of mediaIds) {
          for (const cleanup of [
            () => db.mediaVariantAttemptFile.deleteMany({ where: { mediaId } }),
            () => db.mediaVariantLease.deleteMany({ where: { mediaId } }),
            () => db.mediaVariant.deleteMany({ where: { mediaId } }),
            () => db.media.deleteMany({ where: { id: mediaId } }),
          ]) {
            try {
              await cleanup();
            } catch (error) {
              failures.push(error);
            }
          }
        }

        try {
          await db.$disconnect();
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

      if (failures.length) {
        throw new AggregateError(
          failures,
          "Media reconciliation cleanup failed",
        );
      }
    });

    it("protects active output and repeatedly cleans late writes after expiry", async () => {
      const { derivativeStorage, createDerivativeKey } =
        await import("./media-storage.server");
      const { reconcileVariantAttempts } =
        await import("./media-variant-reconciliation.server");
      const mediaId = randomUUID();
      const source = `${randomUUID()}.png`;
      const key = createDerivativeKey(mediaId, source, "thumbnail", 1);
      const token = randomUUID();
      await createMedia(mediaId, source);
      await db.mediaVariantLease.create({
        data: { mediaId, token, expiresAt: new Date("2099-01-01T00:00:00Z") },
      });
      await db.mediaVariantAttemptFile.create({
        data: { key, mediaId, token },
      });
      await derivativeStorage.put(key, Buffer.from("first"));

      const options = { batchSize: 1, cursor: key.slice(0, -1) };
      const active = await reconcileVariantAttempts(options);

      expect(active.items.find((item) => item.key === key)?.status).toBe(
        "active",
      );
      expect(await derivativeStorage.exists(key)).toBe(true);

      await db.mediaVariantLease.update({
        where: { mediaId },
        data: { expiresAt: new Date("2000-01-01T00:00:00Z") },
      });
      await reconcileVariantAttempts(options);

      expect(await derivativeStorage.exists(key)).toBe(false);

      await derivativeStorage.put(key, Buffer.from("late"));
      await Promise.all([
        reconcileVariantAttempts(options),
        reconcileVariantAttempts(options),
      ]);

      expect(await derivativeStorage.exists(key)).toBe(false);
      expect(
        await db.mediaVariantAttemptFile.findUnique({ where: { key } }),
      ).not.toBeNull();
    });

    it("keeps an output when persistence commits while reconciliation waits for the parent lock", async () => {
      const { derivativeStorage, createDerivativeKey } =
        await import("./media-storage.server");
      const { reconcileVariantAttempts } =
        await import("./media-variant-reconciliation.server");
      const mediaId = randomUUID();
      const source = `${randomUUID()}.png`;
      const key = createDerivativeKey(mediaId, source, "thumbnail", 1);
      await createMedia(mediaId, source);
      await db.mediaVariantAttemptFile.create({
        data: { key, mediaId, token: randomUUID() },
      });
      await derivativeStorage.put(key, Buffer.from("output"));

      let locked!: () => void;
      let proceed!: () => void;
      const hasLock = new Promise<void>((resolve) => {
        locked = resolve;
      });
      const release = new Promise<void>((resolve) => {
        proceed = resolve;
      });
      const persistence = db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Media" WHERE id = ${mediaId} FOR UPDATE`;
        locked();
        await release;
        await tx.mediaVariant.create({
          data: {
            key,
            mediaId,
            sourceKey: source,
            variant: "thumbnail",
            version: 1,
            width: 1,
            height: 1,
            size: 6,
            format: "webp",
            mime: "image/webp",
          },
        });
      });

      await hasLock;
      const reconciliation = reconcileVariantAttempts({
        batchSize: 1,
        cursor: key.slice(0, -1),
      });

      try {
        await vi.waitFor(async () => {
          const waiting = await db.$queryRaw<{ count: bigint }[]>`
            SELECT count(*)::bigint AS count FROM pg_stat_activity
            WHERE pid <> pg_backend_pid() AND wait_event_type = 'Lock'
              AND query LIKE '%SELECT id FROM "Media"%FOR UPDATE%'`;
          expect(Number(waiting[0].count)).toBeGreaterThan(0);
        });
      } finally {
        proceed();
        await persistence;
      }

      expect((await reconciliation).items[0]).toEqual({
        key,
        status: "referenced",
      });
      expect(await derivativeStorage.exists(key)).toBe(true);
    });

    it.each([
      ["missing output", 1, false, false],
      ["obsolete version", 99, true, false],
      ["changed source", 1, true, true],
    ])(
      "retires %s metadata without touching the canonical file",
      async (_name, version, exists, changedSource) => {
        const { derivativeStorage, mediaStorage, createDerivativeKey } =
          await import("./media-storage.server");
        const { reconcileVariantMetadata } =
          await import("./media-variant-metadata-reconciliation.server");
        const mediaId = randomUUID();
        const source = `${randomUUID()}.png`;
        const oldSource = `${randomUUID()}.png`;
        const key = createDerivativeKey(mediaId, source, "thumbnail", 1);
        await createMedia(mediaId, source);
        await mediaStorage.put(source, Buffer.from("canonical"));
        await db.mediaVariant.create({
          data: {
            key,
            mediaId,
            sourceKey: changedSource ? oldSource : source,
            variant: "thumbnail",
            version,
            width: 1,
            height: 1,
            size: 6,
            format: "webp",
            mime: "image/webp",
          },
        });

        if (exists) {
          await derivativeStorage.put(key, Buffer.from("output"));
        }

        const result = await reconcileVariantMetadata({
          batchSize: 1,
          cursor: key.slice(0, -1),
        });

        expect(result.items[0]).toEqual({ key, status: "retired" });
        expect(await db.mediaVariant.findUnique({ where: { key } })).toBeNull();
        expect(await mediaStorage.read(source)).toEqual(
          Buffer.from("canonical"),
        );
        expect(await derivativeStorage.exists(key)).toBe(exists);
      },
    );
  },
);
