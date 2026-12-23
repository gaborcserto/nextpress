import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  contentTestUrl,
  createContentTestIdentity,
  openContentTestDatabase,
  verifyContentTestDatabase,
  removeContentTestRows,
  type ContentTestDatabase,
} from "../testing/content-transaction-fixtures";

const identity = createContentTestIdentity();
const { slug, actor } = identity;
let db: ContentTestDatabase;

describe.skipIf(!contentTestUrl)(
  "isolated content transactions: public listing",
  () => {
    beforeAll(async () => {
      db = await openContentTestDatabase(identity);
    });
    afterAll(async () => {
      if (!db) {
        return;
      }

      await verifyContentTestDatabase(db);
      await removeContentTestRows(db, identity);
    });

    it("excludes drafts, missing dates and future schedules from anonymous endpoints", async () => {
      const { GET: contentIndex } =
        await import("@/app/api/public/content/route");
      const { GET: navigation } =
        await import("@/app/api/public/navigation/route");
      const { GET: publicPage } =
        await import("@/app/api/public/pages/[slug]/route");
      const { GET: publicPost } =
        await import("@/app/api/public/posts/[slug]/route");
      const { GET: posts } = await import("@/app/api/public/posts/route");
      const { GET: search } = await import("@/app/api/public/search/route");
      const { GET: tags } = await import("@/app/api/public/tags/route");
      const { GET: taxonomyPosts } =
        await import("@/app/api/public/taxonomies/[type]/[slug]/route");

      const states = [
        { name: "draft", status: "DRAFT", publishedAt: new Date("2020-01-01") },
        { name: "missing", status: "PUBLISHED", publishedAt: null },
        {
          name: "future",
          status: "PUBLISHED",
          publishedAt: new Date("2099-01-01"),
        },
        {
          name: "live",
          status: "PUBLISHED",
          publishedAt: new Date("2020-01-01"),
        },
      ] as const;

      for (const { name, status, publishedAt } of states) {
        const tag = await db.taxonomy.create({
          data: { slug: `${slug}-${name}`, name, type: "TAG" },
        });

        await db.page.createMany({
          data: (["PAGE", "POST"] as const).map((type) => ({
            type,
            status,
            publishedAt,
            slug: `${slug}-${name}-${type.toLowerCase()}`,
            title: slug,
            content: "",
            inHeaderMenu: true,
          })),
        });

        const post = await db.page.findUniqueOrThrow({
          where: { slug: `${slug}-${name}-post` },
        });
        await db.pageOnTaxonomy.create({
          data: { pageId: post.id, taxonomyId: tag.id },
        });

        const expectedStatus = name === "live" ? 200 : 404;

        const pageResponse = await publicPage(
          new Request("http://localhost/api/public/pages"),
          {
            params: Promise.resolve({ slug: `${slug}-${name}-page` }),
          },
        );

        const postResponse = await publicPost(
          new Request("http://localhost/api/public/posts"),
          {
            params: Promise.resolve({ slug: post.slug }),
          },
        );

        expect(pageResponse.status, name).toBe(expectedStatus);
        expect(postResponse.status, name).toBe(expectedStatus);
      }

      const livePage = { slug: `${slug}-live-page` };
      const livePost = { slug: `${slug}-live-post` };
      const liveTag = { slug: `${slug}-live` };
      const response = await search(
        new Request(`http://localhost/api/public/search?q=${slug}`),
      );

      expect(await response.json()).toMatchObject({
        total: 2,
        results: [livePage, livePost],
        taxonomies: [liveTag],
      });

      const menu = await navigation(
        new Request("http://localhost/api/public/navigation"),
      );
      expect(await menu.json()).toMatchObject({ header: [livePage] });

      const index = await contentIndex(
        new Request("http://localhost/api/public/content?kind=PAGE"),
      );
      expect(await index.json()).toMatchObject({ items: [livePage] });

      const archive = await posts(
        new Request("http://localhost/api/public/posts"),
      );
      expect(await archive.json()).toMatchObject({ posts: [livePost] });

      const tagList = await tags(
        new Request("http://localhost/api/public/tags"),
      );
      expect(await tagList.json()).toMatchObject({ tags: [liveTag] });

      const hiddenTag = await taxonomyPosts(
        new Request("http://localhost/api/public/taxonomies"),
        {
          params: Promise.resolve({ type: "TAG", slug: `${slug}-future` }),
        },
      );

      expect(await hiddenTag.json()).toMatchObject({ posts: [] });
    });

    it("searches and filters across posts before applying deterministic pagination", async () => {
      const { listPages } = await import("./page-queries");

      const tag = await db.taxonomy.create({
        data: { slug: slug + "-discovery-tag", name: "Discovery", type: "TAG" },
      });

      const category = await db.taxonomy.create({
        data: {
          slug: slug + "-discovery-category",
          name: "News",
          type: "CATEGORY",
        },
      });

      const candidates = await db.page.createManyAndReturn({
        data: ["alpha", "beta", "excluded"].map((name) => ({
          type: "POST",
          slug: slug + "-discovery-" + name,
          title: "Discovery tie",
          content: "",
          status: "PUBLISHED",
          publishedAt: new Date("2099-01-01"),
        })),
      });

      const matching = candidates.filter(
        ({ slug }) => !slug.endsWith("excluded"),
      );
      await db.pageOnTaxonomy.createMany({
        data: matching.flatMap(({ id }) => [
          { pageId: id, taxonomyId: tag.id },
          { pageId: id, taxonomyId: category.id },
        ]),
      });
      const filters = {
        q: (slug + "-DISCOVERY").toUpperCase(),
        status: "SCHEDULED",
        tag: tag.slug,
        category: category.slug,
        sort: "title",
        direction: "asc",
      } as const;

      const first = await listPages(0, 1, { type: "POST", actor, filters });
      const second = await listPages(1, 1, { type: "POST", actor, filters });
      const unauthenticated = await listPages(0, 1, { type: "POST", filters });

      expect(first.total).toBe(2);
      expect(second.total).toBe(2);
      expect([...first.items, ...second.items].map(({ id }) => id)).toEqual(
        matching.map(({ id }) => id).sort(),
      );
      expect(first.items[0]).toMatchObject({
        publicationState: "SCHEDULED",
        publishedAt: new Date("2099-01-01"),
        createdAt: expect.any(Date),
        updatedAt: expect.any(Date),
      });
      expect(unauthenticated).toEqual({ items: [], total: 0 });
    });

    it("matches page types as displayed and reverses date sorting", async () => {
      const { listPages } = await import("./page-queries");
      const entries = [
        {
          kind: "gallery-old",
          layout: "GALLERY",
          createdAt: new Date("2020-01-01"),
        },
        {
          kind: "gallery-new",
          layout: "GALLERY",
          createdAt: new Date("2021-01-01"),
        },
        {
          kind: "legacy",
          layout: "CONTACT",
          createdAt: new Date("2022-01-01"),
        },
      ] as const;
      await db.page.createMany({
        data: entries.map(({ kind, ...fields }) => ({
          ...fields,
          type: "PAGE",
          slug: slug + "-layouts-" + kind,
          title: kind,
          content: "",
        })),
      });
      const match = {
        q: slug + "-layouts",
        status: "DRAFT",
        sort: "createdAt",
      } as const;

      const oldest = await listPages(0, 1, {
        actor,
        filters: { ...match, pageType: "gallery", direction: "asc" },
      });

      const newest = await listPages(0, 1, {
        actor,
        filters: { ...match, pageType: "gallery", direction: "desc" },
      });

      const standard = await listPages(0, 10, {
        actor,
        filters: { ...match, pageType: "standard" },
      });

      expect(oldest.total).toBe(2);
      expect(oldest.items[0]?.title).toBe("gallery-old");
      expect(newest.items[0]?.title).toBe("gallery-new");
      expect(standard.items.map(({ title }) => title)).toEqual(["legacy"]);
    });

    it("sorts taxonomy by post usage while excluding page links from the count", async () => {
      const { listTaxonomyPage } = await import("./tagRepo");

      const a = await db.taxonomy.create({
        data: { slug: slug + "-usage-low", name: "Low use", type: "CATEGORY" },
      });

      const b = await db.taxonomy.create({
        data: {
          slug: slug + "-usage-high",
          name: "High use",
          type: "CATEGORY",
        },
      });

      const page = await db.page.create({
        data: {
          slug: slug + "-usage-page",
          title: "Page",
          type: "PAGE",
          content: "",
        },
      });

      const post = await db.page.create({
        data: {
          slug: slug + "-usage-post",
          title: "Post",
          type: "POST",
          content: "",
        },
      });
      await db.pageOnTaxonomy.createMany({
        data: [
          { pageId: page.id, taxonomyId: a.id },
          { pageId: post.id, taxonomyId: b.id },
        ],
      });
      const filters = {
        type: "CATEGORY",
        q: slug + "-USAGE",
        sort: "usedCount",
        direction: "desc",
      } as const;

      const first = await listTaxonomyPage(filters, 1, 1);
      const second = await listTaxonomyPage(filters, 2, 1);
      const beyond = await listTaxonomyPage(filters, 3, 1);

      expect(first).toMatchObject({
        items: [{ id: b.id, usedCount: 1 }],
        total: 2,
        pages: 2,
      });
      expect(second.items).toMatchObject([{ id: a.id, usedCount: 0 }]);
      expect(beyond).toMatchObject({ items: [], page: 3, total: 2, pages: 2 });
    });
  },
);
