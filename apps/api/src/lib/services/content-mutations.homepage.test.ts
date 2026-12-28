// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  requireContentWrite,
  createPageWithTaxonomies,
  updatePageWithTaxonomies,
} = vi.hoisted(() => ({
  requireContentWrite: vi.fn(),
  createPageWithTaxonomies: vi.fn(),
  updatePageWithTaxonomies: vi.fn(),
}));

vi.mock("@/lib/auth/content-access", () => ({
  contentWriteWhere: vi.fn(() => ({})),
  requireContentWrite,
}));
vi.mock("@/lib/repos/page-aggregate", () => ({
  createPageWithTaxonomies,
  updatePageWithTaxonomies,
}));
vi.mock("@/lib/repos/tagRepo", () => ({ validateTaxonomyIds: vi.fn() }));
vi.mock("@/lib/settings/homepage-settings.server", () => ({
  isHomepageBaseSelected: vi.fn(async () => false),
}));

import {
  createContentService,
  updateContentService,
} from "./content-mutations.server";

import type { ContentActor } from "@/lib/auth/content-access";

const actor = {
  id: "editor-1",
  role: "EDITOR",
} as unknown as ContentActor;

const homepage = {
  id: "home-1",
  type: "PAGE",
  layout: "HOME",
  slug: "home",
  title: "Home",
  status: "PUBLISHED",
};

const ordinaryPage = {
  ...homepage,
  id: "about-1",
  layout: "STANDARD",
  slug: "about",
};

const createBody = {
  type: "PAGE",
  status: "DRAFT",
  slug: "landing",
  title: "Landing",
  layout: "HOME",
  tagIds: [],
};

beforeEach(() => {
  vi.resetAllMocks();
  requireContentWrite.mockResolvedValue(homepage);
  createPageWithTaxonomies.mockResolvedValue({ id: "new-1" });
  updatePageWithTaxonomies.mockResolvedValue({ id: "home-1" });
});

describe("Homepage protection on the single-page update path", () => {
  it("refuses to move the Homepage to draft and leaves the page untouched", async () => {
    await expect(
      updateContentService(
        "PAGE",
        "home-1",
        { status: "DRAFT", expectedVersion: 0 },
        actor,
      ),
    ).rejects.toMatchObject({
      name: "PageConflictError",
      code: "PROTECTED_HOMEPAGE_STATUS",
    });
    expect(updatePageWithTaxonomies).not.toHaveBeenCalled();
  });

  it("keeps draft editing of the Homepage content available", async () => {
    await updateContentService(
      "PAGE",
      "home-1",
      { title: "Welcome", expectedVersion: 0 },
      actor,
    );
    expect(updatePageWithTaxonomies).toHaveBeenCalledTimes(1);
  });

  it("keeps publishing the Homepage available", async () => {
    await updateContentService(
      "PAGE",
      "home-1",
      { status: "PUBLISHED", expectedVersion: 0 },
      actor,
    );
    expect(updatePageWithTaxonomies).toHaveBeenCalledTimes(1);
  });

  it("allows moving an ordinary page to draft", async () => {
    requireContentWrite.mockResolvedValue(ordinaryPage);
    await updateContentService(
      "PAGE",
      "about-1",
      { status: "DRAFT", expectedVersion: 0 },
      actor,
    );
    expect(updatePageWithTaxonomies).toHaveBeenCalledTimes(1);
  });

  it("refuses to convert an ordinary page into the Homepage even when no Homepage exists", async () => {
    requireContentWrite.mockResolvedValue(ordinaryPage);

    await expect(
      updateContentService(
        "PAGE",
        "about-1",
        { layout: "HOME", expectedVersion: 0 },
        actor,
      ),
    ).rejects.toMatchObject({
      name: "PageConflictError",
      code: "PROTECTED_SYSTEM_PAGE_IDENTITY",
    });
    expect(updatePageWithTaxonomies).not.toHaveBeenCalled();
  });
});

describe("Homepage protection on the single-page create path", () => {
  it("refuses to create a page with the Homepage layout even when no Homepage exists", async () => {
    await expect(
      createContentService("PAGE", createBody, actor),
    ).rejects.toMatchObject({
      name: "PageConflictError",
      code: "PROTECTED_SYSTEM_PAGE_IDENTITY",
    });
    expect(createPageWithTaxonomies).not.toHaveBeenCalled();
  });

  it("still creates an ordinary page", async () => {
    await createContentService(
      "PAGE",
      { ...createBody, layout: "STANDARD" },
      actor,
    );
    expect(createPageWithTaxonomies).toHaveBeenCalledTimes(1);
  });
});
