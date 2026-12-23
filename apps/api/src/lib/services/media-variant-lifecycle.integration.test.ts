import { randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Client } from "pg";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { disposableDatabaseName } from "../testing/disposable-database";
import { verifyDisposableDatabase } from "../testing/docker-database";

const url = process.env.NEXTPRESS_CONTENT_TEST_DATABASE_URL;

describe.skipIf(!url)("derivative lifecycle with disposable PostgreSQL", () => {
  let db: typeof import("@nextpress/db/src/client").prisma;
  let root: string;

  beforeAll(async () => {
    const name = disposableDatabaseName(
      url,
      process.env.DATABASE_URL,
      "content",
    );
    db = (await import("@nextpress/db/src/client")).prisma;
    await verifyDisposableDatabase(name, db);
    root = await mkdtemp(path.join(tmpdir(), "nextpress-variant-lifecycle-"));
    vi.stubEnv("MEDIA_STORAGE_ROOT", root);
  });

  afterAll(async () => {
    vi.unstubAllEnvs();

    if (root) {
      await rm(root, { recursive: true, force: true });
    }

    if (db) {
      await db.$disconnect();
    }
  });

  it("persists complete files, reuses them, and repairs missing outputs", async () => {
    const { generateMediaVariants } =
      await import("./media-variant-lifecycle.server");
    const { mediaStorage, derivativeStorage } =
      await import("./media-storage.server");
    const id = randomUUID();
    const key = `${randomUUID()}.png`;
    const input = await sharp({
      create: { width: 400, height: 200, channels: 3, background: "red" },
    })
      .png()
      .toBuffer();
    await mediaStorage.put(key, input);
    await db.media.create({
      data: { id, key, url: `/media/${id}`, mime: "image/png" },
    });

    const first = await generateMediaVariants(id);
    expect(first.status).toBe("complete");
    const rows = await db.mediaVariant.findMany({
      where: { mediaId: id },
      orderBy: { variant: "asc" },
    });
    expect(rows).toHaveLength(2);

    const attempts = await db.mediaVariantAttemptFile.findMany({
      where: { mediaId: id },
    });
    expect(attempts.map((attempt) => attempt.key).sort()).toEqual(
      rows.map((row) => row.key).sort(),
    );
    expect(
      await db.mediaVariantLease.findUnique({ where: { mediaId: id } }),
    ).toBeNull();

    for (const row of rows) {
      const bytes = await derivativeStorage.read(row.key);
      expect(row).toMatchObject({
        sourceKey: key,
        version: 1,
        format: "webp",
        mime: "image/webp",
        size: bytes.length,
      });
      expect(await sharp(bytes).metadata()).toMatchObject({
        width: row.width,
        height: row.height,
        format: "webp",
      });
    }

    const second = await generateMediaVariants(id);
    expect(
      second.items.filter((item) => item.status === "reused"),
    ).toHaveLength(2);
    expect(
      (await db.mediaVariant.findMany({ where: { mediaId: id } }))
        .map((row) => row.key)
        .sort(),
    ).toEqual(rows.map((row) => row.key).sort());
    await derivativeStorage.remove(rows[0].key);
    const repaired = await generateMediaVariants(id);
    expect(repaired.items.some((item) => item.status === "generated")).toBe(
      true,
    );
    expect(await db.mediaVariant.count({ where: { mediaId: id } })).toBe(2);
    expect(await mediaStorage.read(key)).toEqual(input);

    const corrupted = await db.mediaVariant.findFirstOrThrow({
      where: { mediaId: id, variant: "thumbnail" },
    });
    await writeFile(
      path.join(root, "derivatives", corrupted.key),
      Buffer.alloc(corrupted.size),
    );
    const repairedCorruption = await generateMediaVariants(id);
    expect(repairedCorruption.items).toContainEqual({
      id: "thumbnail",
      status: "generated",
    });
    const replacement = await db.mediaVariant.findUniqueOrThrow({
      where: {
        mediaId_variant_version: {
          mediaId: id,
          variant: "thumbnail",
          version: 1,
        },
      },
    });
    expect(replacement.key).not.toBe(corrupted.key);
    expect((await derivativeStorage.read(replacement.key)).length).toBe(
      replacement.size,
    );
    expect(await mediaStorage.read(key)).toEqual(input);
  });

  it("deletes derivative records and files together with unreferenced media", async () => {
    const { generateMediaVariants } =
      await import("./media-variant-lifecycle.server");
    const { mediaStorage, derivativeStorage } =
      await import("./media-storage.server");
    const { deleteMedia } = await import("./media.server");
    const id = randomUUID();
    const key = `${randomUUID()}.png`;
    const input = await sharp({
      create: { width: 400, height: 200, channels: 3, background: "red" },
    })
      .png()
      .toBuffer();
    await mediaStorage.put(key, input);
    await db.media.create({
      data: { id, key, url: `/media/${id}`, mime: "image/png" },
    });
    expect((await generateMediaVariants(id)).status).toBe("complete");
    const variants = await db.mediaVariant.findMany({ where: { mediaId: id } });
    expect(variants).toHaveLength(2);

    const { acquireVariantLease, registerVariantAttemptFile } =
      await import("./media-variant-ownership.server");
    const lease = await acquireVariantLease(id);

    if (lease.status !== "acquired") {
      throw new Error("Expected lease");
    }

    await deleteMedia(id, { id: "test-admin", role: "ADMIN" });
    expect(await db.media.findUnique({ where: { id } })).toBeNull();
    expect(await db.mediaVariant.count({ where: { mediaId: id } })).toBe(0);
    expect(
      await db.mediaVariantLease.findUnique({ where: { mediaId: id } }),
    ).toBeNull();
    expect(
      await registerVariantAttemptFile({
        mediaId: id,
        sourceKey: key,
        mime: "image/png",
        token: lease.token,
        key: "after-delete",
      }),
    ).toBe(false);
    await expect(mediaStorage.read(key)).rejects.toMatchObject({
      code: "ENOENT",
    });

    for (const variant of variants) {
      expect(await derivativeStorage.exists(variant.key)).toBe(false);
    }
  });

  it("fences a superseded lease across independent database connections", async () => {
    const {
      acquireVariantLease,
      lockVariantLease,
      registerVariantAttemptFile,
      releaseVariantLease,
    } = await import("./media-variant-ownership.server");
    const id = randomUUID();
    const key = `${randomUUID()}.png`;
    await db.media.create({
      data: { id, key, url: `/media/${id}`, mime: "image/png" },
    });
    const first = await acquireVariantLease(id);
    expect(first.status).toBe("acquired");

    if (first.status !== "acquired") {
      throw new Error("Expected lease");
    }

    const client = new Client({ connectionString: url });
    await client.connect();

    try {
      const contender = await client.query(
        `INSERT INTO "MediaVariantLease" ("mediaId",token,"expiresAt") VALUES ($1,'contender',timezone('UTC', clock_timestamp()) + interval '2 minutes') ON CONFLICT ("mediaId") DO UPDATE SET token=EXCLUDED.token, "expiresAt"=EXCLUDED."expiresAt" WHERE "MediaVariantLease"."expiresAt" <= timezone('UTC', clock_timestamp()) RETURNING token`,
        [id],
      );
      expect(contender.rowCount).toBe(0);
      expect(
        await registerVariantAttemptFile({
          mediaId: id,
          sourceKey: key,
          mime: "image/png",
          token: first.token,
          key: "attempt-file",
        }),
      ).toBe(true);
      await client.query(
        `UPDATE "MediaVariantLease" SET "expiresAt" = timezone('UTC', clock_timestamp()) - interval '1 second' WHERE "mediaId"=$1`,
        [id],
      );
      const second = await acquireVariantLease(id);
      expect(second.status).toBe("acquired");

      if (second.status !== "acquired") {
        throw new Error("Expected replacement lease");
      }

      expect(
        await db.$transaction((tx) => lockVariantLease(tx, id, first.token)),
      ).toBe(false);
      expect(
        await registerVariantAttemptFile({
          mediaId: id,
          sourceKey: key,
          mime: "image/png",
          token: first.token,
          key: "stale-file",
        }),
      ).toBe(false);
      await releaseVariantLease(id, first.token);
      expect(
        await db.$transaction((tx) => lockVariantLease(tx, id, second.token)),
      ).toBe(true);
      expect(
        await db.mediaVariantAttemptFile.findUnique({
          where: { key: "attempt-file" },
        }),
      ).toMatchObject({ mediaId: id, token: first.token });
      await releaseVariantLease(id, second.token);
    } finally {
      await client.end();
    }
  });

  it.each([false, true])(
    "does not persist output when deletion wins during a paused write (repair: %s)",
    async (repair) => {
      const { generateMediaVariants } =
        await import("./media-variant-lifecycle.server");
      const { mediaStorage, derivativeStorage } =
        await import("./media-storage.server");
      const { deleteMedia } = await import("./media.server");
      const id = randomUUID();
      const key = `${randomUUID()}.png`;
      const input = await sharp({
        create: { width: 400, height: 200, channels: 3, background: "red" },
      })
        .png()
        .toBuffer();
      await mediaStorage.put(key, input);
      await db.media.create({
        data: { id, key, url: `/media/${id}`, mime: "image/png" },
      });

      if (repair) {
        expect((await generateMediaVariants(id)).status).toBe("complete");
        const original = await db.mediaVariant.findFirstOrThrow({
          where: { mediaId: id, variant: "thumbnail" },
        });
        await writeFile(
          path.join(root, "derivatives", original.key),
          Buffer.alloc(original.size),
        );
      }

      let signal = () => {};

      let release = () => {};
      const started = new Promise<void>((resolve) => {
        signal = resolve;
      });
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      const put = derivativeStorage.put.bind(derivativeStorage);
      const paused = vi
        .spyOn(derivativeStorage, "put")
        .mockImplementation(async (outputKey, bytes) => {
          signal();
          await gate;

          return put(outputKey, bytes);
        });
      const generation = generateMediaVariants(id);

      try {
        await started;
        expect((await generateMediaVariants(id)).status).toBe("busy");
        await deleteMedia(id, { id: "test-admin", role: "ADMIN" });
      } finally {
        release();
      }

      try {
        expect((await generation).status).toBe("source_changed");
        expect(await db.mediaVariant.count({ where: { mediaId: id } })).toBe(0);
        expect(await db.media.findUnique({ where: { id } })).toBeNull();
      } finally {
        paused.mockRestore();
      }
    },
  );

  it("rejects output after another connection changes the canonical source", async () => {
    const { generateMediaVariants } =
      await import("./media-variant-lifecycle.server");
    const { mediaStorage, derivativeStorage } =
      await import("./media-storage.server");
    const id = randomUUID();
    const key = `${randomUUID()}.png`;
    const input = await sharp({
      create: { width: 400, height: 200, channels: 3, background: "blue" },
    })
      .png()
      .toBuffer();
    await mediaStorage.put(key, input);
    await db.media.create({
      data: { id, key, url: `/media/${id}`, mime: "image/png" },
    });

    let signal = () => {};

    let release = () => {};
    const started = new Promise<void>((resolve) => {
      signal = resolve;
    });
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const put = derivativeStorage.put.bind(derivativeStorage);
    const paused = vi
      .spyOn(derivativeStorage, "put")
      .mockImplementation(async (outputKey, bytes) => {
        signal();
        await gate;

        return put(outputKey, bytes);
      });
    const generation = generateMediaVariants(id);
    const client = new Client({ connectionString: url });

    try {
      await started;
      await client.connect();
      await client.query('UPDATE "Media" SET key=$1 WHERE id=$2', [
        `${randomUUID()}.png`,
        id,
      ]);
    } finally {
      await client.end();
      release();
    }

    try {
      expect((await generation).status).toBe("source_changed");
      expect(await db.mediaVariant.count({ where: { mediaId: id } })).toBe(0);
      expect(await mediaStorage.read(key)).toEqual(input);
    } finally {
      paused.mockRestore();
    }
  });

  it("prevents concurrent repair of the same damaged derivative", async () => {
    const { generateMediaVariants } =
      await import("./media-variant-lifecycle.server");
    const { mediaStorage, derivativeStorage } =
      await import("./media-storage.server");
    const id = randomUUID();
    const key = `${randomUUID()}.png`;
    const input = await sharp({
      create: { width: 400, height: 200, channels: 3, background: "green" },
    })
      .png()
      .toBuffer();
    await mediaStorage.put(key, input);
    await db.media.create({
      data: { id, key, url: `/media/${id}`, mime: "image/png" },
    });
    expect((await generateMediaVariants(id)).status).toBe("complete");
    const original = await db.mediaVariant.findFirstOrThrow({
      where: { mediaId: id, variant: "thumbnail" },
    });
    await writeFile(
      path.join(root, "derivatives", original.key),
      Buffer.alloc(original.size),
    );

    let signal = () => {};

    let release = () => {};
    const started = new Promise<void>((resolve) => {
      signal = resolve;
    });
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const put = derivativeStorage.put.bind(derivativeStorage);
    const paused = vi
      .spyOn(derivativeStorage, "put")
      .mockImplementation(async (outputKey, bytes) => {
        signal();
        await gate;

        return put(outputKey, bytes);
      });
    const repair = generateMediaVariants(id);

    try {
      await started;
      expect((await generateMediaVariants(id)).status).toBe("busy");
    } finally {
      release();
    }

    try {
      expect((await repair).status).toBe("complete");
      const replacement = await db.mediaVariant.findFirstOrThrow({
        where: { mediaId: id, variant: "thumbnail" },
      });
      expect(replacement.key).not.toBe(original.key);
      expect(
        await db.mediaVariant.count({
          where: { mediaId: id, variant: "thumbnail" },
        }),
      ).toBe(1);
    } finally {
      paused.mockRestore();
    }
  });
});
