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

import { deleteMedia, MediaReferencedError } from "./media.server";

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
