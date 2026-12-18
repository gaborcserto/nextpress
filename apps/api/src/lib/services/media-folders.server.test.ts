import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  delete: vi.fn(),
  findUnique: vi.fn(),
  findMany: vi.fn(),
  updateMany: vi.fn(),
  update: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("@nextpress/db/src/client", () => ({
  prisma: {
    mediaFolder: {
      create: mocks.create,
      delete: mocks.delete,
      findUnique: mocks.findUnique,
      findMany: mocks.findMany,
      update: mocks.update,
    },
    media: { updateMany: mocks.updateMany },
    $transaction: mocks.transaction,
  },
}));

import {
  createMediaFolder,
  deleteMediaFolder,
  listMediaFolders,
  MediaFolderConflictError,
  moveMedia,
  updateMediaFolder,
} from "./media-folders.server";

const transaction = {
  mediaFolder: {
    create: mocks.create,
    delete: mocks.delete,
    findUnique: mocks.findUnique,
    findMany: mocks.findMany,
    update: mocks.update,
  },
  media: { updateMany: mocks.updateMany },
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.transaction.mockImplementation(
    (operation: (client: typeof transaction) => Promise<unknown>) =>
      operation(transaction),
  );
});

describe("media folders", () => {
  it("returns bounded direct-child pages with a continuation cursor", async () => {
    mocks.findMany.mockResolvedValue([
      {
        id: "first",
        name: "A",
        parentId: null,
        _count: { children: 0, media: 1 },
      },
      {
        id: "second",
        name: "B",
        parentId: null,
        _count: { children: 0, media: 0 },
      },
    ]);

    await expect(listMediaFolders({ limit: 1 })).resolves.toEqual({
      items: [
        {
          id: "first",
          name: "A",
          parentId: null,
          childCount: 0,
          mediaCount: 1,
        },
      ],
      nextCursor: "first",
    });
    expect(mocks.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { parentId: null },
        take: 2,
        orderBy: [{ name: "asc" }, { id: "asc" }],
      }),
    );
  });

  it("creates a child folder only after its parent exists", async () => {
    mocks.findUnique.mockResolvedValue({ id: "parent" });
    mocks.create.mockResolvedValue({
      id: "child",
      name: "Events",
      parentId: "parent",
    });

    await expect(createMediaFolder("Events", "parent")).resolves.toEqual({
      id: "child",
      name: "Events",
      parentId: "parent",
    });
    expect(mocks.create).toHaveBeenCalledWith({
      data: { name: "Events", parentId: "parent" },
      select: { id: true, name: true, parentId: true },
    });
    expect(mocks.transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: "Serializable",
    });
  });

  it("reports duplicate sibling names as a folder conflict", async () => {
    mocks.create.mockRejectedValue(
      Object.assign(new Error(), { code: "P2002" }),
    );

    await expect(createMediaFolder("Events", null)).rejects.toThrow(
      MediaFolderConflictError,
    );
  });

  it("rejects moving a folder beneath itself", async () => {
    mocks.findUnique
      .mockResolvedValueOnce({ id: "folder" })
      .mockResolvedValueOnce({ id: "folder" })
      .mockResolvedValueOnce({ parentId: "folder" });

    await expect(
      updateMediaFolder("folder", "Events", "folder"),
    ).rejects.toThrow(MediaFolderConflictError);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("refuses to delete folders containing media or child folders", async () => {
    mocks.findUnique.mockResolvedValue({ _count: { children: 1, media: 0 } });

    await expect(deleteMediaFolder("folder")).rejects.toThrow(
      MediaFolderConflictError,
    );
    expect(mocks.delete).not.toHaveBeenCalled();
  });

  it("keeps bulk media moves owner-scoped and atomic", async () => {
    mocks.updateMany.mockResolvedValue({ count: 1 });

    await expect(
      moveMedia(["one", "two"], null, { id: "author", role: "AUTHOR" }),
    ).rejects.toThrow();
    expect(mocks.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ["one", "two"] }, uploadedById: "author" },
      data: { folderId: null },
    });
    expect(mocks.transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: "Serializable",
    });
  });

  it("moves multiple assets in one scoped update and changes only folder ownership", async () => {
    mocks.findUnique.mockResolvedValue({ id: "destination" });
    mocks.updateMany.mockResolvedValue({ count: 2 });

    await expect(
      moveMedia(["one", "two"], "destination", {
        id: "editor",
        role: "EDITOR",
      }),
    ).resolves.toBeUndefined();
    expect(mocks.updateMany).toHaveBeenCalledOnce();
    expect(mocks.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ["one", "two"] } },
      data: { folderId: "destination" },
    });
    expect(mocks.transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: "Serializable",
    });
  });
});
