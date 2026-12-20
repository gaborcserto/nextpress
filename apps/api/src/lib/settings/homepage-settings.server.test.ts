import { DEFAULT_HOMEPAGE_SETTINGS } from "@nextpress/shared/homepage-settings";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { pageFindFirst, pageFindMany } = vi.hoisted(() => ({
  pageFindFirst: vi.fn(),
  pageFindMany: vi.fn(),
}));

vi.mock("@nextpress/db/src/client", () => ({
  prisma: { page: { findFirst: pageFindFirst, findMany: pageFindMany } },
}));

import {
  homepageReferenceIds,
  readHomepageReferenceLabels,
  readPublishedHomepageComposition,
} from "./homepage-settings.server";

const now = new Date("2026-06-01T00:00:00Z");

beforeEach(() => {
  vi.resetAllMocks();
});

describe("homepage composition", () => {
  it("collects each referenced post and category once", () => {
    const settings = {
      ...DEFAULT_HOMEPAGE_SETTINGS,
      carousel: {
        enabled: true,
        visibleOn: { minimal: false, magazine: true },
        mode: "manual" as const,
        slides: 3,
        contentIds: ["a", "b"],
      },
      ticker: { enabled: true, postIds: ["b", "c"] },
      categories: { enabled: true, categoryIds: ["x", "x"] },
    };

    expect(homepageReferenceIds(settings)).toEqual({
      contentIds: ["a", "b"],
      postIds: ["b", "c"],
      categoryIds: ["x"],
    });
  });

  it("reads the composition of the published Home page only", async () => {
    pageFindFirst.mockResolvedValue({
      homepageComposition: {
        ...DEFAULT_HOMEPAGE_SETTINGS,
        featured: {
          enabled: true,
          layout: "lead",
          mode: "manual",
          postIds: ["post-1"],
        },
      },
    });

    const composition = await readPublishedHomepageComposition(now);

    expect(composition.featured.postIds).toEqual(["post-1"]);
    expect(pageFindFirst).toHaveBeenCalledWith({
      where: {
        type: "PAGE",
        layout: "HOME",
        status: "PUBLISHED",
        publishedAt: { not: null, lte: now },
      },
      select: { homepageComposition: true },
    });
  });

  it("falls back to the automatic homepage when no published Home page exists", async () => {
    pageFindFirst.mockResolvedValue(null);

    await expect(readPublishedHomepageComposition(now)).resolves.toEqual(
      DEFAULT_HOMEPAGE_SETTINGS,
    );
  });
});

describe("homepage reference labels", () => {
  it("labels carousel pages with their content type and keeps the editor order", async () => {
    pageFindMany.mockResolvedValue([
      {
        id: "page-gallery",
        title: "Gallery",
        slug: "gallery",
        type: "PAGE",
        layout: "GALLERY",
        status: "PUBLISHED",
        publishedAt: new Date("2026-01-01T00:00:00Z"),
        cover: null,
      },
      {
        id: "post-1",
        title: "Story",
        slug: "story",
        type: "POST",
        layout: "STANDARD",
        status: "PUBLISHED",
        publishedAt: new Date("2026-01-02T00:00:00Z"),
        cover: null,
      },
    ]);
    const settings = {
      ...DEFAULT_HOMEPAGE_SETTINGS,
      carousel: {
        ...DEFAULT_HOMEPAGE_SETTINGS.carousel,
        mode: "manual" as const,
        contentIds: ["page-gallery", "post-1"],
      },
    };

    const references = await readHomepageReferenceLabels(settings, now);

    expect(
      references.posts.map(({ id, contentType }) => ({ id, contentType })),
    ).toEqual([
      { id: "page-gallery", contentType: "GALLERY" },
      { id: "post-1", contentType: "POST" },
    ]);
  });
});
