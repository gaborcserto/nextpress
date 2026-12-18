import { MediaLibraryBrowseSchema } from "@nextpress/shared/media";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ContentForbiddenError } from "@/lib/auth/content-access";

import { browseMedia, editMedia } from "./media-library.server";

const { findMany, update, variantFindMany } = vi.hoisted(() => ({
  findMany: vi.fn(),
  update: vi.fn(),
  variantFindMany: vi.fn(),
}));
vi.mock("@nextpress/db/src/client", () => ({
  prisma: {
    media: { findMany, update },
    mediaVariant: { findMany: variantFindMany },
  },
}));

beforeEach(() => {
  findMany.mockReset();
  update.mockReset();
  variantFindMany.mockReset().mockResolvedValue([]);
});

describe("asset library", () => {
  it("uses one owner-scoped query for a globally ordered mixed page", async () => {
    const rows = Array.from({ length: 25 }, (_, index) => ({
      id: String(index),
      mime: index % 2 ? "application/pdf" : "image/webp",
    }));
    findMany.mockResolvedValue(rows);
    const query = MediaLibraryBrowseSchema.parse({
      kind: "all",
      page: 2,
      sort: "filename",
      direction: "asc",
      q: "report",
    });

    const result = await browseMedia(
      query,
      { id: "owner", role: "AUTHOR" },
      query.kind,
    );

    expect(findMany).toHaveBeenCalledTimes(1);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          folderId: null,
          uploadedById: "owner",
          OR: ["filename", "title", "alt", "caption", "description"].map(
            (column) => ({
              [column]: { contains: "report", mode: "insensitive" },
            }),
          ),
        },
        orderBy: [{ filename: { sort: "asc", nulls: "last" } }, { id: "asc" }],
        skip: 24,
        take: 25,
      }),
    );
    expect(result).toEqual({
      items: rows.slice(0, 24).map((item) => ({ ...item, variants: [] })),
      hasMore: true,
    });
  });

  it("keeps the original image-only default and supports the document filter", async () => {
    findMany.mockResolvedValue([]);
    const actor = { id: "editor", role: "EDITOR" } as const;
    const query = MediaLibraryBrowseSchema.parse({});

    await browseMedia(query, actor, query.kind);
    await browseMedia(query, actor, "document");

    expect(findMany).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: { folderId: null, mime: { not: "application/pdf" } },
      }),
    );
    expect(findMany).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: { folderId: null, mime: "application/pdf" },
      }),
    );
  });

  it("scopes searches and pagination to the selected folder", async () => {
    findMany.mockResolvedValue([]);
    const folderId = "cm123456789012345678901234";
    const query = MediaLibraryBrowseSchema.parse({ kind: "all", folderId });

    await browseMedia(query, { id: "editor", role: "EDITOR" }, query.kind);

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { folderId } }),
    );
  });

  it("rejects a subscriber before querying assets", async () => {
    const query = MediaLibraryBrowseSchema.parse({ kind: "all" });

    await expect(
      browseMedia(query, { id: "subscriber", role: "SUBSCRIBER" }, query.kind),
    ).rejects.toThrow(ContentForbiddenError);
    expect(findMany).not.toHaveBeenCalled();
  });

  it("saves an explicit media title without changing the original filename", async () => {
    update.mockResolvedValue({ id: "asset", title: "Homepage cover" });

    await editMedia(
      "asset",
      {
        title: "Homepage cover",
        alt: "A quiet garden",
        caption: null,
        description: null,
      },
      { id: "editor", role: "EDITOR" },
    );

    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "asset" },
        data: {
          title: "Homepage cover",
          alt: "A quiet garden",
          caption: null,
          description: null,
        },
      }),
    );
  });
});
