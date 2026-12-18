// @vitest-environment node

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { disposableDatabaseName } from "../testing/disposable-database";
import { verifyDisposableDatabase } from "../testing/docker-database";

import type { ContentActor } from "@/lib/auth/content-access";

const testUrl = process.env.NEXTPRESS_CONTENT_TEST_DATABASE_URL;
const prefix = `editorial-actions-${randomUUID()}`;

describe.skipIf(!testUrl)("bulk and duplicate editorial actions", () => {
  let db: typeof import("@nextpress/db/src/client").prisma;
  let editor: ContentActor;
  let author: ContentActor;
  let applyBulk: typeof import("./content-bulk.server").applyBulkContentService;
  let duplicate: typeof import("./content-duplicate.server").duplicateContentService;
  let createContent: typeof import("./content-mutations.server").createContentService;
  let tagId: string;

  beforeAll(async () => {
    const { prisma } = await import("@nextpress/db/src/client");

    const expectedName = disposableDatabaseName(
      testUrl,
      process.env.DATABASE_URL,
      "content",
    );
    await verifyDisposableDatabase(expectedName, prisma);
    db = prisma;

    ({ applyBulkContentService: applyBulk } =
      await import("./content-bulk.server"));
    ({ duplicateContentService: duplicate } =
      await import("./content-duplicate.server"));
    ({ createContentService: createContent } =
      await import("./content-mutations.server"));

    const editorUser = await db.user.create({
      data: {
        id: `${prefix}-editor`,
        name: "Editor",
        email: `${prefix}-e@example.test`,
      },
    });

    const authorUser = await db.user.create({
      data: {
        id: `${prefix}-author`,
        name: "Author",
        email: `${prefix}-a@example.test`,
      },
    });
    editor = { id: editorUser.id, role: "EDITOR" };
    author = { id: authorUser.id, role: "AUTHOR" };

    const tag = await db.taxonomy.create({
      data: { type: "TAG", name: "Field notes", slug: `${prefix}-tag` },
    });
    tagId = tag.id;
  });

  afterAll(async () => {
    if (!db) {
      return;
    }

    await verifyDisposableDatabase(
      disposableDatabaseName(testUrl, process.env.DATABASE_URL, "content"),
      db,
    );
    await db.page.deleteMany({ where: { slug: { startsWith: prefix } } });
    await db.taxonomy.deleteMany({ where: { slug: { startsWith: prefix } } });
    await db.user.deleteMany({ where: { id: { startsWith: prefix } } });
    await db.$disconnect();
  });

  async function createPost(name: string, actor: ContentActor = editor) {
    const created = await createContent(
      "POST",
      {
        type: "POST",
        status: "DRAFT",
        slug: `${prefix}-${name}`,
        title: `Post ${name}`,
        tagIds: [],
      },
      actor,
    );

    return db.page.findUniqueOrThrow({ where: { id: created.id } });
  }

  async function currentVersion(id: string) {
    const row = await db.page.findUniqueOrThrow({
      where: { id },
      select: { workingVersion: true },
    });

    return row.workingVersion;
  }

  it("publishes drafts, reports each item and skips items already published", async () => {
    const first = await createPost("publish-first");
    const second = await createPost("publish-second");

    const result = await applyBulk(
      "POST",
      {
        action: "publish",
        items: [
          { id: first.id, expectedVersion: 0 },
          { id: second.id, expectedVersion: 0 },
        ],
      },
      editor,
    );

    expect(result.results).toEqual([
      { id: first.id, outcome: "updated" },
      { id: second.id, outcome: "updated" },
    ]);
    const published = await db.page.findUniqueOrThrow({
      where: { id: first.id },
    });
    expect(published.status).toBe("PUBLISHED");
    expect(published.publishedAt).not.toBeNull();
    expect(published.workingVersion).toBe(1);

    const repeated = await applyBulk(
      "POST",
      { action: "publish", items: [{ id: first.id, expectedVersion: 1 }] },
      editor,
    );

    expect(repeated.results).toEqual([{ id: first.id, outcome: "unchanged" }]);
    expect(await currentVersion(first.id)).toBe(1);
  });

  it("reports stale versions as conflicts without writing and keeps other items", async () => {
    const stale = await createPost("stale-version");
    const fresh = await createPost("fresh-version");

    const result = await applyBulk(
      "POST",
      {
        action: "publish",
        items: [
          { id: stale.id, expectedVersion: 7 },
          { id: fresh.id, expectedVersion: 0 },
        ],
      },
      editor,
    );

    expect(result.results).toEqual([
      { id: stale.id, outcome: "failed", code: "conflict" },
      { id: fresh.id, outcome: "updated" },
    ]);
    expect(
      await db.page.findUniqueOrThrow({ where: { id: stale.id } }),
    ).toMatchObject({
      status: "DRAFT",
      workingVersion: 0,
    });
  });

  it("protects system pages from being moved to draft", async () => {
    const home = await db.page.create({
      data: {
        type: "PAGE",
        layout: "HOME",
        status: "PUBLISHED",
        slug: `${prefix}-home`,
        title: "Home",
        content: "",
        publishedAt: new Date("2025-01-01"),
        workingVersion: 0,
      },
    });

    const standard = await db.page.create({
      data: {
        type: "PAGE",
        status: "PUBLISHED",
        slug: `${prefix}-standard`,
        title: "Standard",
        content: "",
        publishedAt: new Date("2025-01-01"),
        workingVersion: 0,
      },
    });

    const result = await applyBulk(
      "PAGE",
      {
        action: "draft",
        items: [
          { id: home.id, expectedVersion: 0 },
          { id: standard.id, expectedVersion: 0 },
        ],
      },
      editor,
    );

    expect(result.results).toEqual([
      { id: home.id, outcome: "failed", code: "protected" },
      { id: standard.id, outcome: "updated" },
    ]);
    expect(
      (await db.page.findUniqueOrThrow({ where: { id: home.id } })).status,
    ).toBe("PUBLISHED");
    expect(
      (await db.page.findUniqueOrThrow({ where: { id: standard.id } })).status,
    ).toBe("DRAFT");
  });

  it("adds a tag once to each Post and rejects tags on Pages before writing", async () => {
    const post = await createPost("tag-target");

    const added = await applyBulk(
      "POST",
      {
        action: "addTag",
        tagId,
        items: [{ id: post.id, expectedVersion: 0 }],
      },
      editor,
    );
    expect(added.results).toEqual([{ id: post.id, outcome: "updated" }]);

    const linked = await db.pageOnTaxonomy.findMany({
      where: { pageId: post.id },
      select: { taxonomyId: true },
    });
    expect(linked.map(({ taxonomyId }) => taxonomyId)).toEqual([tagId]);

    const again = await applyBulk(
      "POST",
      {
        action: "addTag",
        tagId,
        items: [{ id: post.id, expectedVersion: 1 }],
      },
      editor,
    );
    expect(again.results).toEqual([{ id: post.id, outcome: "unchanged" }]);

    await expect(
      applyBulk(
        "PAGE",
        {
          action: "addTag",
          tagId,
          items: [{ id: post.id, expectedVersion: 0 }],
        },
        editor,
      ),
    ).rejects.toMatchObject({ name: "PageValidationError" });
  });

  it("applies each item's ownership rules for authors", async () => {
    const owned = await createPost("author-owned", author);
    const others = await createPost("author-other");

    const result = await applyBulk(
      "POST",
      {
        action: "publish",
        items: [
          { id: owned.id, expectedVersion: 0 },
          { id: others.id, expectedVersion: 0 },
        ],
      },
      author,
    );

    expect(result.results).toEqual([
      { id: owned.id, outcome: "updated" },
      { id: others.id, outcome: "failed", code: "forbidden" },
    ]);
  });

  it("duplicates a published Post as a new draft with copied editorial content and tags", async () => {
    const source = await createPost("duplicate-source");
    await applyBulk(
      "POST",
      {
        action: "addTag",
        tagId,
        items: [{ id: source.id, expectedVersion: 0 }],
      },
      editor,
    );
    await applyBulk(
      "POST",
      { action: "publish", items: [{ id: source.id, expectedVersion: 1 }] },
      editor,
    );

    const copy = await duplicate("POST", source.id, editor);

    const stored = await db.page.findUniqueOrThrow({
      where: { id: copy.id },
      include: { taxonomies: true },
    });

    expect(copy.id).not.toBe(source.id);
    expect(stored).toMatchObject({
      status: "DRAFT",
      publishedAt: null,
      slug: `${source.slug}-copy`,
      title: source.title,
      authorId: editor.id,
      inHeaderMenu: false,
      inFooterMenu: false,
      workingVersion: 0,
    });
    expect(stored.taxonomies.map(({ taxonomyId }) => taxonomyId)).toEqual([
      tagId,
    ]);

    const second = await duplicate("POST", source.id, editor);
    expect(
      (await db.page.findUniqueOrThrow({ where: { id: second.id } })).slug,
    ).toBe(`${source.slug}-copy-2`);
  });

  it("refuses to duplicate protected system pages and copies for authorized actors only", async () => {
    const home = await db.page.findFirstOrThrow({
      where: { slug: `${prefix}-home` },
    });
    await expect(duplicate("PAGE", home.id, editor)).rejects.toMatchObject({
      code: "PROTECTED_SYSTEM_PAGE_IDENTITY",
    });

    const others = await createPost("duplicate-forbidden");
    const { ContentForbiddenError } = await import("@/lib/auth/content-access");

    await expect(duplicate("POST", others.id, author)).rejects.toBeInstanceOf(
      ContentForbiddenError,
    );
  });
});
