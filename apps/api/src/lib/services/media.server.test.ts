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

import { processImageVariants } from "./media-variants.server";
import {
  listMedia,
  MediaBusyError,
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

describe("secure media uploads", () => {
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

    await storeMedia(
      { bytes: Buffer.from("pdf"), extension: "pdf", mime: "application/pdf" },
      actor,
      {},
    );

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
});
