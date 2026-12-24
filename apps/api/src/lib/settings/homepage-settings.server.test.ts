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
  isHomepageBaseSelected,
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

    const references = await readHomepageReferenceLabels(
      settings,
      { id: "editor-1", role: "EDITOR" },
      now,
    );

    expect(
      references.posts.map(({ id, contentType }) => ({ id, contentType })),
    ).toEqual([
      { id: "page-gallery", contentType: "GALLERY" },
      { id: "post-1", contentType: "POST" },
    ]);
  });

  const selected = {
    ...DEFAULT_HOMEPAGE_SETTINGS,
    carousel: {
      ...DEFAULT_HOMEPAGE_SETTINGS.carousel,
      mode: "manual" as const,
      contentIds: ["draft-post"],
    },
  };
  const draftOfAnotherAuthor = {
    id: "draft-post",
    title: "Unpublished secret",
    slug: "unpublished-secret",
    type: "POST",
    layout: "STANDARD",
    status: "DRAFT",
    publishedAt: null,
    authorId: "author-2",
    cover: {
      id: "cover-1",
      url: "/media/cover-1",
      alt: "",
      mime: "image/png",
      width: 1,
      height: 1,
    },
  };

  it("names an unavailable story only to a viewer who may edit it", async () => {
    pageFindMany.mockResolvedValue([draftOfAnotherAuthor]);

    const author = await readHomepageReferenceLabels(selected, {
      id: "author-1",
      role: "AUTHOR",
    });

    const owner = await readHomepageReferenceLabels(selected, {
      id: "author-2",
      role: "AUTHOR",
    });

    expect(author.posts).toEqual([
      {
        id: "draft-post",
        title: "",
        slug: "",
        available: false,
        contentType: "POST",
        cover: null,
      },
    ]);
    expect(owner.posts[0]).toMatchObject({
      title: "Unpublished secret",
      available: false,
    });
  });

  it("gives an anonymous viewer no detail about a draft, and keeps a missing id as a placeholder", async () => {
    pageFindMany.mockResolvedValue([draftOfAnotherAuthor]);

    const anonymous = await readHomepageReferenceLabels(
      {
        ...selected,
        carousel: {
          ...selected.carousel,
          contentIds: ["draft-post", "missing-post"],
        },
      },
      null,
    );

    expect(
      anonymous.posts.map(({ id, title, available }) => ({
        id,
        title,
        available,
      })),
    ).toEqual([
      { id: "draft-post", title: "", available: false },
      { id: "missing-post", title: "", available: false },
    ]);
    expect(anonymous.posts[0]?.cover).toBeNull();
  });
});

describe("Homepage base redirect", () => {
  const selecting = {
    ...DEFAULT_HOMEPAGE_SETTINGS,
    base: {
      mode: "page" as const,
      pageId: "selected",
      latest: DEFAULT_HOMEPAGE_SETTINGS.base.latest,
    },
  };

  it("redirects a page only when it is the published standard page the Homepage selects", async () => {
    pageFindFirst
      .mockResolvedValueOnce({ homepageComposition: selecting })
      .mockResolvedValueOnce({ id: "selected" });

    await expect(isHomepageBaseSelected("selected", now)).resolves.toBe(true);
  });

  it("does not redirect an ineligible page, such as a gallery, that a stored composition selects", async () => {
    pageFindFirst
      .mockResolvedValueOnce({ homepageComposition: selecting })
      .mockResolvedValueOnce(null);

    await expect(isHomepageBaseSelected("selected", now)).resolves.toBe(false);
  });
});
