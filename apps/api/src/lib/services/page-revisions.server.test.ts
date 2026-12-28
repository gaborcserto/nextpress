import { Prisma } from "@nextpress/db/generated/prisma/client";
import { DEFAULT_HOMEPAGE_SETTINGS } from "@nextpress/shared/homepage-settings";
import { describe, expect, it, vi } from "vitest";

vi.mock("@nextpress/db/src/client", () => ({ prisma: {} }));

import {
  createPageRevision,
  recordedTaxonomies,
  recordPageRevision,
  type RecordPageRevisionInput,
} from "./page-revisions.server";

const publishedAt = new Date("2026-12-01T10:00:00.000Z");

function input(
  overrides: Partial<RecordPageRevisionInput> = {},
): RecordPageRevisionInput {
  return {
    pageId: "page-1",
    actorId: "editor-1",
    fields: {
      title: "Field notes",
      slug: "field-notes",
      excerpt: null,
      content: "[]",
      layout: "STANDARD",
      editorialLabel: null,
      homepageComposition: null,
      pageDocument: null,
      taxonomies: null,
    },
    status: "DRAFT",
    publishedAt: null,
    workingVersion: 3,
    note: "SAVE",
    ...overrides,
  };
}

/** The stored form of the latest revision: the same fields as the input, plus identity and time. */
function stored(request: RecordPageRevisionInput) {
  return {
    id: "rev-latest",
    createdAt: new Date("2026-12-02T09:00:00.000Z"),
    pageId: request.pageId,
    authorId: request.actorId,
    ...request.fields,
    status: request.status,
    publishedAt: request.publishedAt,
    workingVersion: request.workingVersion,
    note: request.note,
  };
}

function transaction(latest: ReturnType<typeof stored> | null) {
  const create = vi.fn(async ({ data }: { data: unknown }) => ({
    id: "rev-new",
    ...(data as object),
  }));
  const findFirst = vi.fn().mockResolvedValue(latest);

  return {
    tx: { pageRevision: { findFirst, create } } as never,
    create,
    findFirst,
  };
}

describe("recordPageRevision", () => {
  it("records the first version of a page", async () => {
    const { tx, create } = transaction(null);

    const revision = await recordPageRevision(tx, input());

    expect(revision).toMatchObject({ id: "rev-new", title: "Field notes" });
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("adds a revision when only a category assignment changes", async () => {
    const base = input();
    const { tx, create } = transaction(stored(base));
    const request = input({
      fields: {
        ...base.fields,
        taxonomies: { tagIds: [], categoryIds: ["category-news"] },
      },
    });

    await expect(recordPageRevision(tx, request)).resolves.not.toBeNull();
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("treats the same assignments listed in a different order as unchanged", async () => {
    const request = input({
      fields: {
        ...input().fields,
        taxonomies: { tagIds: ["tag-b", "tag-a"], categoryIds: [] },
      },
    });
    const { tx, create } = transaction(stored(request));
    const sameInOtherOrder = input({
      fields: {
        ...request.fields,
        taxonomies: { tagIds: ["tag-a", "tag-b"], categoryIds: [] },
      },
    });

    await expect(recordPageRevision(tx, sameInOtherOrder)).resolves.toBeNull();
    expect(create).not.toHaveBeenCalled();
  });

  it("records explicitly empty assignments as a revision even when the latest one has none recorded", async () => {
    const base = input();
    const { tx, create } = transaction(stored(base));
    const request = input({
      fields: {
        ...base.fields,
        taxonomies: { tagIds: [], categoryIds: [] },
      },
    });

    await expect(recordPageRevision(tx, request)).resolves.not.toBeNull();
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("adds nothing for a save that leaves the latest revision's content unchanged", async () => {
    const request = input();
    const { tx, create } = transaction(stored(request));

    await expect(recordPageRevision(tx, request)).resolves.toBeNull();
    expect(create).not.toHaveBeenCalled();
  });

  it("reads the latest revision by creation time, newest first", async () => {
    const request = input();
    const { tx, findFirst } = transaction(stored(request));

    await recordPageRevision(tx, request);

    expect(findFirst).toHaveBeenCalledWith({
      where: { pageId: "page-1" },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
  });

  it.each([
    ["content", { fields: { ...input().fields, content: '[{"text":"new"}]' } }],
    ["status", { status: "PUBLISHED" as const }],
    ["publication time", { publishedAt }],
    [
      "Home composition",
      {
        fields: {
          ...input().fields,
          homepageComposition: {
            ...DEFAULT_HOMEPAGE_SETTINGS,
            carousel: {
              ...DEFAULT_HOMEPAGE_SETTINGS.carousel,
              mode: "manual" as const,
              contentIds: ["page-2"],
            },
          },
        },
      },
    ],
  ])("adds a revision when the %s changes", async (_, change) => {
    const previous = input();
    const { tx, create } = transaction(stored(previous));

    await recordPageRevision(tx, input(change));

    expect(create).toHaveBeenCalledTimes(1);
  });

  it("treats composition keys in a different order as the same composition", async () => {
    const composition = DEFAULT_HOMEPAGE_SETTINGS;
    const reordered = Object.fromEntries(
      Object.entries(composition).reverse(),
    ) as typeof composition;
    const previous = input({
      fields: { ...input().fields, homepageComposition: composition },
    });
    const { tx, create } = transaction(stored(previous));

    await expect(
      recordPageRevision(
        tx,
        input({
          fields: { ...input().fields, homepageComposition: reordered },
        }),
      ),
    ).resolves.toBeNull();
    expect(create).not.toHaveBeenCalled();
  });

  it("keeps the responsible user and the working version of each revision", async () => {
    const { tx, create } = transaction(null);

    await recordPageRevision(
      tx,
      input({ actorId: "admin-2", workingVersion: 7 }),
    );

    expect(create.mock.calls[0]?.[0].data).toMatchObject({
      authorId: "admin-2",
      workingVersion: 7,
      note: "SAVE",
    });
  });
});

describe("recorded taxonomy assignments", () => {
  it("reads a missing or malformed record as unknown, so a restore keeps the current assignments", () => {
    expect(recordedTaxonomies(null)).toBeNull();
    expect(recordedTaxonomies(undefined)).toBeNull();
    expect(recordedTaxonomies({ tagIds: "tag-a" })).toBeNull();
    expect(
      recordedTaxonomies({ tagIds: [], categoryIds: [], extra: true }),
    ).toBeNull();
  });

  it("reads an explicit empty record as empty, which is different from unknown", () => {
    expect(recordedTaxonomies({ tagIds: [], categoryIds: [] })).toEqual({
      tagIds: [],
      categoryIds: [],
    });
  });

  it("stores unknown assignments as SQL NULL rather than a JSON null", async () => {
    const { tx, create } = transaction(null);

    await recordPageRevision(tx, input());

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ taxonomies: Prisma.DbNull }),
      }),
    );
  });
});

describe("createPageRevision", () => {
  it("always adds a revision, so a restore is a new step even when content matches", async () => {
    const request = input();
    const { tx, create, findFirst } = transaction(stored(request));

    await createPageRevision(tx, request);

    expect(create).toHaveBeenCalledTimes(1);
    expect(findFirst).not.toHaveBeenCalled();
  });
});
