import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { disposableDatabaseName } from "../testing/disposable-database";
import { verifyDisposableDatabase } from "../testing/docker-database";

const url = process.env.NEXTPRESS_CONTENT_TEST_DATABASE_URL;

describe.skipIf(!url)(
  "media upload variant generation and delivery with disposable PostgreSQL",
  () => {
    let db: typeof import("@nextpress/db/src/client").prisma;
    let root: string | undefined;
    let actor: { id: string; role: "AUTHOR" };
    let actorId: string | undefined;
    const mediaIds: string[] = [];

    beforeAll(async () => {
      const name = disposableDatabaseName(
        url,
        process.env.DATABASE_URL,
        "content",
      );
      db = (await import("@nextpress/db/src/client")).prisma;
      await verifyDisposableDatabase(name, db);
      const user = await db.user.create({
        data: { name: "Media variant verification author" },
      });
      actorId = user.id;
      actor = { id: user.id, role: "AUTHOR" };
      root = await mkdtemp(path.join(tmpdir(), "nextpress-variant-upload-"));
      vi.stubEnv("MEDIA_STORAGE_ROOT", root);
    });

    afterAll(async () => {
      const failures: unknown[] = [];

      if (db) {
        try {
          const { deleteMedia } = await import("./media.server");

          for (const id of mediaIds) {
            try {
              await deleteMedia(id, actor);
            } catch (error) {
              failures.push(error);
            }
          }
        } catch (error) {
          failures.push(error);
        }

        if (actorId) {
          try {
            await db.user.delete({ where: { id: actorId } });
          } catch (error) {
            failures.push(error);
          }
        }

        try {
          await db.$disconnect();
        } catch (error) {
          failures.push(error);
        }
      }

      vi.unstubAllEnvs();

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
          "Media variant integration cleanup failed",
        );
      }
    });

    it("persists canonical bytes before producing and serving a current derivative", async () => {
      const { mediaStorage } = await import("./media-storage.server");
      const { storeMedia } = await import("./media.server");
      const { serveMediaVariant } = await import("./media-serving.server");

      const source = await sharp({
        create: {
          width: 640,
          height: 360,
          channels: 3,
          background: "royalblue",
        },
      })
        .png()
        .toBuffer();

      const media = await storeMedia(
        { bytes: source, extension: "png", mime: "image/png" },
        actor,
        {
          width: 640,
          height: 360,
        },
      );
      mediaIds.push(media.id);

      const stored = await db.media.findUnique({
        where: { id: media.id },
        select: { key: true },
      });

      if (!stored?.key) {
        throw new Error("Uploaded canonical media was not persisted");
      }

      expect(await mediaStorage.read(stored.key)).toEqual(source);

      const variant = await db.mediaVariant.findUnique({
        where: {
          mediaId_variant_version: {
            mediaId: media.id,
            variant: "thumbnail",
            version: 1,
          },
        },
      });
      expect(variant).toMatchObject({
        sourceKey: stored?.key,
        mime: "image/webp",
        format: "webp",
        width: 160,
        height: 90,
      });

      const response = await serveMediaVariant(media.id, "thumbnail", actor);

      expect(response.status).toBe(200);
      expect(response.headers.get("Content-Type")).toBe("image/webp");
      expect(response.headers.get("Cache-Control")).toBe("private, no-store");
      expect(
        await sharp(Buffer.from(await response.arrayBuffer())).metadata(),
      ).toMatchObject({ format: "webp", width: 160, height: 90 });
    });
  },
);
