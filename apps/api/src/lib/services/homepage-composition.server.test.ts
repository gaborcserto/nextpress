import { Prisma } from "@nextpress/db/generated/prisma/client";
import { DEFAULT_HOMEPAGE_SETTINGS } from "@nextpress/shared/homepage-settings";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { pageCount, taxonomyCount } = vi.hoisted(() => ({
  pageCount: vi.fn(),
  taxonomyCount: vi.fn(),
}));

vi.mock("@nextpress/db/src/client", () => ({ prisma: {} }));

import {
  homepageCompositionJson,
  homepageCompositionReferencesMissing,
} from "./homepage-composition.server";

const db = {
  page: { count: pageCount },
  taxonomy: { count: taxonomyCount },
} as unknown as Parameters<typeof homepageCompositionReferencesMissing>[0];

beforeEach(() => {
  vi.resetAllMocks();
});

describe("homepage composition references", () => {
  it("accepts existing stories and categories and checks their types", async () => {
    pageCount.mockResolvedValue(1);
    taxonomyCount.mockResolvedValue(1);

    await expect(
      homepageCompositionReferencesMissing(db, {
        ...DEFAULT_HOMEPAGE_SETTINGS,
        featured: {
          enabled: true,
          layout: "lead",
          mode: "manual",
          postIds: ["post-1"],
        },
        categories: { enabled: true, categoryIds: ["cat-1"] },
      }),
    ).resolves.toBe(false);
    expect(pageCount).toHaveBeenCalledWith({
      where: { id: { in: ["post-1"] }, type: "POST" },
    });
    expect(taxonomyCount).toHaveBeenCalledWith({
      where: { id: { in: ["cat-1"] }, type: "CATEGORY" },
    });
  });

  it("reports a missing story so the caller can refuse the save", async () => {
    pageCount.mockResolvedValue(0);

    await expect(
      homepageCompositionReferencesMissing(db, {
        ...DEFAULT_HOMEPAGE_SETTINGS,
        featured: {
          enabled: true,
          layout: "lead",
          mode: "manual",
          postIds: ["missing"],
        },
      }),
    ).resolves.toBe(true);
  });

  it("accepts a selected base page only when it is a standard page", async () => {
    pageCount.mockResolvedValue(1);

    await expect(
      homepageCompositionReferencesMissing(db, {
        ...DEFAULT_HOMEPAGE_SETTINGS,
        base: {
          mode: "page",
          pageId: "about",
          latest: { limit: 6, excludeDisplayed: true },
        },
      }),
    ).resolves.toBe(false);
    expect(pageCount).toHaveBeenCalledWith({
      where: { id: "about", type: "PAGE", layout: "STANDARD" },
    });
  });

  it("refuses a selected base that is a gallery, Posts, Home or missing page", async () => {
    pageCount.mockResolvedValue(0);

    await expect(
      homepageCompositionReferencesMissing(db, {
        ...DEFAULT_HOMEPAGE_SETTINGS,
        base: {
          mode: "page",
          pageId: "gallery-1",
          latest: { limit: 6, excludeDisplayed: true },
        },
      }),
    ).resolves.toBe(true);
  });

  it("stores an absent composition as SQL NULL, not as JSON null", () => {
    expect(homepageCompositionJson(null)).toBe(Prisma.DbNull);
    expect(homepageCompositionJson(undefined)).toBe(Prisma.DbNull);
    expect(homepageCompositionJson({ featured: "x" })).toEqual({
      featured: "x",
    });
  });
});
