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

import { ContentNotFoundError } from "@/lib/auth/content-access";

import { serveMedia, serveMediaVariant } from "./media-serving.server";

const actor = { id: "author", role: "AUTHOR" as const };
afterEach(() => {
  vi.restoreAllMocks();
});

beforeEach(() => {
  vi.clearAllMocks();
  generateVariants.mockResolvedValue({ status: "complete", items: [] });
  db.mediaVariant.findMany.mockResolvedValue([]);
  db.media.findMany.mockResolvedValue([]);
});

describe("secure media serving", () => {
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
