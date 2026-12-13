import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { db, storage, derivativeStorage, generateVariants } = vi.hoisted(() => ({
  db: {
    media: { create: vi.fn(), findMany: vi.fn(), findUnique: vi.fn() },
    mediaVariant: { findMany: vi.fn(), findUnique: vi.fn() },
    page: { findMany: vi.fn() },
    $transaction: vi.fn(),
  },
  storage: {
    put: vi.fn(),
    read: vi.fn(),
    readBounded: vi.fn(),
    stream: vi.fn(),
    remove: vi.fn(),
  },
  derivativeStorage: { remove: vi.fn(), readBounded: vi.fn() },
  generateVariants: vi.fn(),
}));
vi.mock("@nextpress/db/src/client", () => ({ prisma: db }));
vi.mock("./media-storage.server", () => ({
  mediaStorage: storage,
  derivativeStorage,
}));
vi.mock("./media-variant-lifecycle.server", () => ({
  generateMediaVariants: generateVariants,
}));

import {
  ContentForbiddenError,
  ContentNotFoundError,
} from "@/lib/auth/content-access";

import { processImageVariants } from "./media-variants.server";
import {
  deleteMedia,
  listMedia,
  MediaBusyError,
  MediaReferencedError,
  serveMedia,
  serveMediaVariant,
  storeMedia,
  uploadMedia,
} from "./media.server";

const actor = { id: "author", role: "AUTHOR" as const };
const image =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADUlEQVQImWNgYGBgAAAABQABh6FO1AAAAABJRU5ErkJggg==";
afterEach(() => {
  vi.restoreAllMocks();
});

beforeEach(() => {
  vi.clearAllMocks();
  generateVariants.mockResolvedValue({ status: "complete", items: [] });
  db.mediaVariant.findMany.mockResolvedValue([]);
  db.media.findMany.mockResolvedValue([]);
});

describe("secure media boundaries", () => {
  it("shares image processing capacity between uploads and variants", async () => {
    let release = () => {};
    let entered = 0;

    let notify = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const ready = new Promise<void>((resolve) => {
      notify = resolve;
    });
    const input = await sharp({
      create: { width: 2, height: 2, channels: 3, background: "red" },
    })
      .png()
      .toBuffer();

    const consume = async () => {
      entered++;

      if (entered === 2) {
        notify();
      }

      await gate;
    };
    const first = processImageVariants(input, "image/png", consume);
    const second = processImageVariants(input, "image/png", consume);

    try {
      await ready;
      await expect(
        uploadMedia({ data: image, mime: "image/png", alt: null }, actor),
      ).rejects.toBeInstanceOf(MediaBusyError);
    } finally {
      release();
      await Promise.all([first, second]);
    }
  });
  it("accepts a valid image close to the maximum supported decoded upload size", async () => {
    const width = 1400;
    const raw = Buffer.alloc(width * width * 3);
    let random = 13;

    for (let index = 0; index < raw.length; index += 1) {
      random = (random * 1_664_525 + 1_013_904_223) >>> 0;
      raw[index] = random >>> 24;
    }

    const jpeg = await sharp(raw, {
      raw: { width, height: width, channels: 3 },
    })
      .jpeg({ quality: 95 })
      .toBuffer();

    expect(jpeg.byteLength).toBeGreaterThan(1_900_000);
    expect(jpeg.byteLength).toBeLessThanOrEqual(2_097_152);
    db.media.create.mockResolvedValue({ id: "large-image" });

    await uploadMedia(
      { data: jpeg.toString("base64"), mime: "image/jpeg", alt: null },
      actor,
    );

    expect(storage.put).toHaveBeenCalledWith(
      expect.stringMatching(/\.jpg$/),
      expect.any(Buffer),
    );
    expect(db.media.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ size: expect.any(Number) }),
      }),
    );
    expect(generateVariants).toHaveBeenCalledWith(
      db.media.create.mock.calls[0][0].data.id,
    );
  });

  it("checks the signature and complete image decoder before storage", async () => {
    await expect(
      uploadMedia({ data: image, mime: "image/jpeg", alt: "spoof" }, actor),
    ).rejects.toThrow();
    await expect(
      uploadMedia(
        { data: image.slice(0, 32), mime: "image/png", alt: "truncated" },
        actor,
      ),
    ).rejects.toThrow();
    expect(storage.put).not.toHaveBeenCalled();
    db.media.create.mockResolvedValue({ id: "asset" });
    await uploadMedia({ data: image, mime: "image/png", alt: "Image" }, actor);
    expect(storage.put).toHaveBeenCalledWith(
      expect.stringMatching(/^[a-f0-9-]{36}\.png$/),
      expect.any(Buffer),
    );
    expect(db.media.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          uploadedById: "author",
          mime: "image/png",
          width: 1,
          height: 1,
        }),
      }),
    );
    expect(generateVariants).toHaveBeenCalledWith(
      db.media.create.mock.calls[0][0].data.id,
    );
  });

  it("keeps canonical upload successful when derivative generation is unavailable", async () => {
    db.media.create.mockResolvedValue({ id: "asset" });
    generateVariants.mockResolvedValue({
      status: "busy",
      items: [],
    });

    await expect(
      uploadMedia({ data: image, mime: "image/png", alt: null }, actor),
    ).resolves.toEqual({ id: "asset" });

    expect(storage.put).toHaveBeenCalledOnce();
    expect(db.media.create).toHaveBeenCalledOnce();
    expect(generateVariants).toHaveBeenCalledWith(
      db.media.create.mock.calls[0][0].data.id,
    );
  });

  it("keeps canonical upload successful after partial variant generation", async () => {
    db.media.create.mockResolvedValue({ id: "asset" });
    generateVariants.mockResolvedValue({
      status: "partial",
      items: [
        { id: "thumbnail", status: "generated" },
        { id: "small", status: "failed", reason: "processing" },
      ],
    });

    await expect(
      uploadMedia({ data: image, mime: "image/png", alt: null }, actor),
    ).resolves.toMatchObject({ id: "asset" });

    expect(storage.put).toHaveBeenCalledOnce();
    expect(db.media.create).toHaveBeenCalledOnce();
  });

  it("stores the normalized animated GIF as the canonical upload", async () => {
    const frames = Buffer.concat([
      Buffer.alloc(200 * 100 * 3, 255),
      Buffer.alloc(200 * 100 * 3),
    ]);

    const animated = await sharp(frames, {
      raw: { width: 200, height: 200, pageHeight: 100, channels: 3 },
    })
      .gif({ delay: [100, 100] })
      .toBuffer();
    db.media.create.mockResolvedValue({ id: "animated" });

    await uploadMedia(
      { data: animated.toString("base64"), mime: "image/gif", alt: null },
      actor,
    );

    const [key, canonical] = storage.put.mock.calls[0];

    expect(key).toMatch(/\.gif$/);
    expect(await sharp(canonical, { animated: true }).metadata()).toMatchObject(
      { format: "gif", pages: 2 },
    );
  });

  it("does not request variants for stored documents", async () => {
    db.media.create.mockResolvedValue({ id: "document" });

    await storeMedia(Buffer.from("pdf"), "pdf", "application/pdf", actor, {});

    expect(generateVariants).not.toHaveBeenCalled();
  });

  it("rejects subscriber uploads and scopes authors' metadata", async () => {
    await expect(
      uploadMedia(
        { data: image, mime: "image/png", alt: "" },
        { id: "subscriber", role: "SUBSCRIBER" },
      ),
    ).rejects.toThrow();
    await listMedia(actor);
    expect(db.media.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { uploadedById: "author", mime: { not: "application/pdf" } },
      }),
    );
  });

  it("requires a due publication before reading anonymously referenced media", async () => {
    db.media.findUnique.mockResolvedValue({
      key: "asset.png",
      mime: "image/png",
    });
    db.page.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ coverId: "asset" }]);
    storage.read.mockResolvedValue(new Uint8Array([1, 2]));

    await expect(serveMedia("asset")).rejects.toBeInstanceOf(
      ContentNotFoundError,
    );
    expect(db.page.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          status: "PUBLISHED",
          publishedAt: { not: null, lte: expect.any(Date) },
          OR: expect.arrayContaining([{ coverId: "asset" }]),
        },
      }),
    );
    expect(storage.read).not.toHaveBeenCalled();

    const response = await serveMedia("asset");

    expect(response.status).toBe(200);
    expect(storage.read).toHaveBeenCalledWith("asset.png");
  });

  it("does not expose a private image through a guessed ID or text that resembles a reference", async () => {
    db.media.findUnique.mockResolvedValue({
      key: "private.png",
      mime: "image/png",
      uploadedById: "author",
    });
    db.page.findMany.mockResolvedValue([
      {
        coverId: null,
        content: "An incidental mention of private",
        excerpt:
          '{"version":1,"blocks":[{"type":"image","mediaId":"private"}]}',
        pageDocument: JSON.stringify({
          version: 1,
          blocks: [
            {
              id: "fake",
              type: "hero",
              version: 1,
              props: { title: '"private"', description: "" },
            },
          ],
        }),
      },
    ]);
    await expect(serveMedia("private")).rejects.toThrow();
    await expect(
      serveMediaVariant("private", "thumbnail"),
    ).rejects.toBeInstanceOf(ContentNotFoundError);
    expect(storage.read).not.toHaveBeenCalled();
    expect(db.mediaVariant.findUnique).not.toHaveBeenCalled();
  });

  it("serves only current-source variants after checking public eligibility", async () => {
    db.media.findUnique.mockResolvedValue({
      key: "source.png",
      mime: "image/png",
      uploadedById: null,
    });
    db.page.findMany.mockResolvedValue([{ coverId: "asset" }]);
    db.mediaVariant.findUnique.mockResolvedValue({
      key: "private-opaque-key",
      sourceKey: "source.png",
      mime: "image/webp",
      format: "webp",
      size: 3,
    });
    derivativeStorage.readBounded.mockResolvedValue(Buffer.from("web"));

    const response = await serveMediaVariant("asset", "thumbnail");

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/webp");
    expect(response.headers.get("Content-Length")).toBe("3");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.text()).toBe("web");
    expect(derivativeStorage.readBounded).toHaveBeenCalledWith(
      "private-opaque-key",
      8_388_608,
    );
  });

  it("accepts a legacy rich image in published content and revokes eligibility when it is removed", async () => {
    db.media.findUnique.mockResolvedValue({
      key: "asset.png",
      mime: "image/png",
      uploadedById: actor.id,
    });
    const content = JSON.stringify([
      { type: "image", mediaId: "asset", alt: "", children: [{ text: "" }] },
    ]);
    db.page.findMany.mockResolvedValueOnce([{ content }]).mockResolvedValue([]);
    storage.read.mockResolvedValue(Buffer.from("image"));

    const published = await serveMedia("asset");

    expect(published.headers.get("Cache-Control")).toBe("private, no-store");
    await expect(
      serveMedia("asset", { id: "other", role: "AUTHOR" }),
    ).rejects.toBeInstanceOf(ContentNotFoundError);
    await expect(serveMedia("asset", actor)).resolves.toMatchObject({
      status: 200,
    });
    await expect(
      serveMedia("asset", { id: "editor", role: "EDITOR" }),
    ).resolves.toMatchObject({ status: 200 });
  });

  it("uses bounded canonical fallback only for a thumbnail-sized asset", async () => {
    db.media.findUnique.mockResolvedValue({
      key: "tiny.png",
      mime: "image/png",
      uploadedById: "author",
      width: 100,
      height: 50,
      size: 3,
    });
    db.mediaVariant.findUnique.mockResolvedValue(null);
    storage.readBounded.mockResolvedValue(Buffer.from("png"));

    const response = await serveMediaVariant("asset", "thumbnail", actor);

    expect(response.headers.get("Content-Type")).toBe("image/png");
    expect(response.headers.get("Content-Length")).toBe("3");
    expect(await response.text()).toBe("png");
    expect(storage.readBounded).toHaveBeenCalledWith("tiny.png", 262_144);

    db.media.findUnique.mockResolvedValue({
      key: "large.png",
      mime: "image/png",
      uploadedById: "author",
      width: 320,
      height: 180,
      size: 3,
    });
    await expect(
      serveMediaVariant("asset", "thumbnail", actor),
    ).rejects.toBeInstanceOf(ContentNotFoundError);
    expect(storage.readBounded).toHaveBeenCalledOnce();
  });

  it("serves the canonical thumbnail fallback anonymously only while published", async () => {
    db.media.findUnique.mockResolvedValue({
      key: "tiny.jpg",
      mime: "image/jpeg",
      uploadedById: "author",
      width: 120,
      height: 160,
      size: 4,
    });
    db.mediaVariant.findUnique.mockResolvedValue(null);
    db.page.findMany
      .mockResolvedValueOnce([{ coverId: "asset" }])
      .mockResolvedValue([]);
    storage.readBounded.mockResolvedValue(Buffer.from("jpeg"));

    const published = await serveMediaVariant("asset", "thumbnail");

    expect(published.headers.get("Content-Type")).toBe("image/jpeg");
    expect(published.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(published.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await published.text()).toBe("jpeg");

    await expect(
      serveMediaVariant("asset", "thumbnail"),
    ).rejects.toBeInstanceOf(ContentNotFoundError);
    expect(storage.readBounded).toHaveBeenCalledOnce();
  });

  it("does not read protected or obsolete variant files", async () => {
    db.media.findUnique.mockResolvedValue({
      key: "source.png",
      mime: "image/png",
      uploadedById: null,
    });
    db.page.findMany.mockResolvedValue([]);

    await expect(
      serveMediaVariant("private", "thumbnail"),
    ).rejects.toBeInstanceOf(ContentNotFoundError);
    expect(db.mediaVariant.findUnique).not.toHaveBeenCalled();
    expect(derivativeStorage.readBounded).not.toHaveBeenCalled();

    db.page.findMany.mockResolvedValue([{ coverId: "private" }]);
    db.mediaVariant.findUnique.mockResolvedValue({
      key: "obsolete",
      sourceKey: "old-source.png",
      mime: "image/webp",
      format: "webp",
      size: 3,
    });
    await expect(
      serveMediaVariant("private", "thumbnail"),
    ).rejects.toBeInstanceOf(ContentNotFoundError);
    expect(derivativeStorage.readBounded).not.toHaveBeenCalled();
  });

  it("serves Unicode PDF attachments only while publicly referenced", async () => {
    db.media.findUnique.mockResolvedValue({
      key: "report.pdf",
      filename: "Árvíztűrő.pdf",
      mime: "application/pdf",
      size: 2,
      uploadedById: actor.id,
    });
    db.page.findMany
      .mockResolvedValueOnce([
        {
          pageDocument: JSON.stringify({
            version: 1,
            blocks: [
              {
                id: "download",
                type: "document",
                version: 1,
                props: {
                  documentId: "report",
                  label: "Report",
                  description: "",
                },
              },
            ],
          }),
        },
      ])
      .mockResolvedValueOnce([]);
    storage.stream.mockImplementation(() => new Response("ok").body);

    const response = await serveMedia("report");

    expect(response.headers.get("Content-Type")).toBe("application/pdf");
    expect(response.headers.get("Content-Disposition")).toBe(
      "attachment; filename=\"document.pdf\"; filename*=UTF-8''%C3%81rv%C3%ADzt%C5%B1r%C5%91.pdf",
    );
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.text()).toBe("ok");
    await expect(serveMedia("report")).rejects.toBeInstanceOf(
      ContentNotFoundError,
    );
    const authorized = await serveMedia("report", actor);
    expect(await authorized.text()).toBe("ok");
  });

  it("removes the stored object when metadata persistence fails", async () => {
    db.media.create.mockRejectedValue(new Error("database failure"));
    db.media.findUnique.mockResolvedValue(null);
    await expect(
      uploadMedia({ data: image, mime: "image/png", alt: "" }, actor),
    ).rejects.toThrow("database failure");
    expect(storage.remove).toHaveBeenCalledWith(
      expect.stringMatching(/\.png$/),
    );
  });

  it("does not create metadata when local storage rejects the upload", async () => {
    storage.put.mockRejectedValueOnce(new Error("storage unavailable"));

    await expect(
      uploadMedia({ data: image, mime: "image/png", alt: null }, actor),
    ).rejects.toThrow("storage unavailable");

    expect(db.media.create).not.toHaveBeenCalled();
  });

  it("treats a mismatched filename extension as display text", async () => {
    db.media.create.mockResolvedValue({ id: "image" });

    await uploadMedia(
      { data: image, mime: "image/png", alt: null, filename: "image.jpg" },
      actor,
    );

    expect(db.media.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          filename: "image.jpg",
          mime: "image/png",
          key: expect.stringMatching(/\.png$/),
        }),
      }),
    );
  });

  it.each(["../secret.png", "subfolder\\asset.png", "asset\u0000.png"])(
    "rejects a filename with unsafe path or control characters",
    async (filename) => {
      await expect(
        uploadMedia(
          { data: image, mime: "image/png", alt: null, filename },
          actor,
        ),
      ).rejects.toThrow();
      expect(storage.put).not.toHaveBeenCalled();
    },
  );

  it("rotates JPEG pixels using EXIF and strips source metadata", async () => {
    const jpeg = await sharp({
      create: { width: 4, height: 2, channels: 3, background: "red" },
    })
      .jpeg()
      .withMetadata({ orientation: 6 })
      .toBuffer();
    db.media.create.mockResolvedValue({ id: "jpeg" });

    await uploadMedia(
      {
        data: jpeg.toString("base64"),
        mime: "image/jpeg",
        alt: null,
        filename: "Őszi kép.jpg",
      },
      actor,
    );

    const stored = await sharp(storage.put.mock.calls[0][1]).metadata();
    expect(stored).toMatchObject({ width: 2, height: 4, format: "jpeg" });
    expect(stored.exif).toBeUndefined();
    expect(db.media.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          filename: "Őszi kép.jpg",
          originalMime: "image/jpeg",
          alt: null,
        }),
      }),
    );
  });

  it("rejects images beyond the decoded pixel budget", async () => {
    const png = await sharp({
      create: { width: 4001, height: 4000, channels: 3, background: "black" },
    })
      .png()
      .toBuffer();

    await expect(
      uploadMedia(
        { data: png.toString("base64"), mime: "image/png", alt: null },
        actor,
      ),
    ).rejects.toThrow();
    expect(storage.put).not.toHaveBeenCalled();
  });

  it("rejects unsupported MIME types and bytes above the compressed size limit", async () => {
    const oversized = Buffer.concat([
      Buffer.from(image, "base64"),
      Buffer.alloc(2_097_152),
    ]);

    await expect(
      uploadMedia({ data: image, mime: "image/gif", alt: null }, actor),
    ).rejects.toThrow();
    await expect(
      uploadMedia(
        { data: oversized.toString("base64"), mime: "image/png", alt: null },
        actor,
      ),
    ).rejects.toThrow();
    expect(storage.put).not.toHaveBeenCalled();
  });

  it("retains bytes when the follow-up read confirms a committed upload", async () => {
    db.media.create.mockRejectedValue(new Error("connection lost"));
    db.media.findUnique.mockResolvedValue({ id: "committed" });

    await expect(
      uploadMedia({ data: image, mime: "image/png", alt: null }, actor),
    ).resolves.toEqual({ id: "committed" });
    expect(storage.remove).not.toHaveBeenCalled();
  });

  it("reports a missing PNG across the authenticated read boundary", async () => {
    db.media.findUnique.mockResolvedValue({
      key: "private.png",
      mime: "image/png",
      uploadedById: actor.id,
    });
    storage.read.mockRejectedValue(
      Object.assign(new Error("Missing file"), { code: "ENOENT" }),
    );

    await expect(serveMedia("asset", actor)).rejects.toBeInstanceOf(
      ContentNotFoundError,
    );
  });
});

describe("media deletion transaction characterization", () => {
  const key = "00000000-0000-0000-0000-000000000001.png";
  let metadataPresent: boolean;
  let filePresent: boolean;
  const tx = {
    $executeRaw: vi.fn(),
    $queryRaw: vi.fn(),
    media: { findUnique: vi.fn(), delete: vi.fn(), count: vi.fn() },
    mediaVariant: { findMany: vi.fn(), deleteMany: vi.fn() },
    mediaVariantLease: { deleteMany: vi.fn() },
    page: { count: vi.fn(), findMany: vi.fn() },
    pageRevision: { findMany: vi.fn() },
  };

  beforeEach(() => {
    vi.resetAllMocks();
    metadataPresent = true;
    filePresent = true;
    tx.media.findUnique.mockImplementation(async () =>
      metadataPresent ? { key, uploadedById: "author" } : null,
    );
    tx.media.delete.mockResolvedValue({});
    tx.media.count.mockResolvedValue(0);
    tx.mediaVariant.findMany.mockResolvedValue([]);
    tx.mediaVariant.deleteMany.mockResolvedValue({ count: 0 });
    tx.mediaVariantLease.deleteMany.mockResolvedValue({ count: 0 });
    tx.page.count.mockResolvedValue(0);
    tx.page.findMany.mockResolvedValue([]);
    tx.pageRevision.findMany.mockResolvedValue([]);
    tx.$queryRaw.mockResolvedValue([]);
    storage.remove.mockImplementation(async () => {
      expect(metadataPresent).toBe(false);
      filePresent = false;
    });
    db.$transaction.mockImplementation(
      async (callback: (client: typeof tx) => Promise<unknown>) => {
        const result = await callback(tx);
        metadataPresent = false;

        return result;
      },
    );
  });

  it("deletes metadata and bytes once even if deletion is requested again", async () => {
    await deleteMedia("asset", actor);
    expect(metadataPresent).toBe(false);
    expect(filePresent).toBe(false);
    await expect(deleteMedia("asset", actor)).rejects.toBeInstanceOf(
      ContentNotFoundError,
    );
    expect(tx.media.delete).toHaveBeenCalledExactlyOnceWith({
      where: { id: "asset" },
    });
    expect(storage.remove).toHaveBeenCalledExactlyOnceWith(key);
  });

  it("removes derivative metadata before the parent and bytes after commit", async () => {
    tx.mediaVariant.findMany.mockResolvedValue([{ key: "variant-key" }]);
    derivativeStorage.remove.mockImplementation(async () => {
      expect(metadataPresent).toBe(false);
    });

    await deleteMedia("asset", actor);
    expect(tx.mediaVariant.deleteMany).toHaveBeenCalledWith({
      where: { mediaId: "asset" },
    });
    expect(tx.mediaVariant.deleteMany.mock.invocationCallOrder[0]).toBeLessThan(
      tx.media.delete.mock.invocationCallOrder[0],
    );
    expect(derivativeStorage.remove).toHaveBeenCalledWith("variant-key");
  });

  it("preserves derivative bytes on an ambiguous commit failure", async () => {
    tx.mediaVariant.findMany.mockResolvedValue([{ key: "variant-key" }]);
    db.$transaction.mockImplementation(
      async (callback: (client: typeof tx) => Promise<unknown>) => {
        await callback(tx);
        throw new Error("commit failure");
      },
    );

    await expect(deleteMedia("asset", actor)).rejects.toThrow("commit failure");
    expect(derivativeStorage.remove).not.toHaveBeenCalled();
    expect(storage.remove).not.toHaveBeenCalled();
  });

  it("preserves the file when metadata deletion fails", async () => {
    tx.media.delete.mockRejectedValue(new Error("database failure"));
    await expect(deleteMedia("asset", actor)).rejects.toThrow(
      "database failure",
    );
    expect(metadataPresent).toBe(true);
    expect(filePresent).toBe(true);
    expect(storage.remove).not.toHaveBeenCalled();
  });

  it("preserves the file when commit fails after the callback", async () => {
    db.$transaction.mockImplementation(
      async (callback: (client: typeof tx) => Promise<unknown>) => {
        await callback(tx);
        throw new Error("commit failure");
      },
    );
    await expect(deleteMedia("asset", actor)).rejects.toThrow("commit failure");
    expect(metadataPresent).toBe(true);
    expect(filePresent).toBe(true);
    expect(storage.remove).not.toHaveBeenCalled();
  });

  it.each(["EACCES", "ENOENT"])(
    "commits metadata when cleanup reports %s",
    async (code) => {
      const failure = Object.assign(new Error("private path"), { code });
      const log = vi.spyOn(console, "error").mockImplementation(() => {});
      filePresent = code !== "ENOENT";
      storage.remove.mockRejectedValue(failure);
      await expect(deleteMedia("asset", actor)).resolves.toBeUndefined();
      expect(metadataPresent).toBe(false);
      expect(filePresent).toBe(code !== "ENOENT");

      if (code === "ENOENT") {
        expect(log).not.toHaveBeenCalled();
      } else {
        expect(JSON.parse(log.mock.calls[0][0])).toMatchObject({
          event: "media.cleanup_failed",
          operation: "media",
          category: "operational",
          errorClass: "EACCES",
        });
        expect(JSON.stringify(log.mock.calls)).not.toContain("private path");
      }

      await expect(deleteMedia("asset", actor)).rejects.toBeInstanceOf(
        ContentNotFoundError,
      );
      log.mockRestore();
    },
  );

  it.each(["page", "revision"])(
    "blocks a %s reference without removing metadata or bytes",
    async (reference) => {
      if (reference === "page") {
        tx.page.count.mockResolvedValue(1);
      } else {
        tx.pageRevision.findMany.mockResolvedValue([
          { pageDocument: '{"version":0,"mediaId":"asset"}' },
        ]);
      }

      await expect(deleteMedia("asset", actor)).rejects.toBeInstanceOf(
        MediaReferencedError,
      );
      expect(tx.media.delete).not.toHaveBeenCalled();
      expect(storage.remove).not.toHaveBeenCalled();
    },
  );

  it("rejects subscribers before the transaction and other authors before deletion", async () => {
    await expect(
      deleteMedia("asset", { id: "subscriber", role: "SUBSCRIBER" }),
    ).rejects.toBeInstanceOf(ContentForbiddenError);
    expect(db.$transaction).not.toHaveBeenCalled();
    await expect(
      deleteMedia("asset", { id: "other", role: "AUTHOR" }),
    ).rejects.toBeInstanceOf(ContentForbiddenError);
    expect(tx.media.delete).not.toHaveBeenCalled();
    expect(storage.remove).not.toHaveBeenCalled();
  });

  it.each(["content", "excerpt"] as const)(
    "protects a historical rich image in %s",
    async (field) => {
      const rich = JSON.stringify([
        { type: "image", mediaId: "asset", alt: "", children: [{ text: "" }] },
      ]);
      tx.pageRevision.findMany.mockResolvedValue([
        { content: null, excerpt: null, [field]: rich },
      ]);

      await expect(deleteMedia("asset", actor)).rejects.toBeInstanceOf(
        MediaReferencedError,
      );
      expect(tx.media.delete).not.toHaveBeenCalled();
      expect(storage.remove).not.toHaveBeenCalled();
    },
  );
});
