import { ContentRecordSchema } from "@nextpress/shared/api-contracts";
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
const { suffix, slug, actor } = identity;
let db: ContentTestDatabase;
let create: typeof import("./page-aggregate").createPageWithTaxonomies;
let update: typeof import("./page-aggregate").updatePageWithTaxonomies;

describe.skipIf(!contentTestUrl)(
  "isolated content transactions: aggregate saves",
  () => {
    beforeAll(async () => {
      db = await openContentTestDatabase(identity);
      ({ createPageWithTaxonomies: create, updatePageWithTaxonomies: update } =
        await import("./page-aggregate"));
    });
    afterAll(async () => {
      if (!db) {
        return;
      }

      await verifyContentTestDatabase(db);
      await db.$executeRaw`DROP TRIGGER IF EXISTS phase1_fail_links ON "PageOnTaxonomy"`;
      await db.$executeRaw`DROP FUNCTION IF EXISTS phase1_fail_links()`;
      await removeContentTestRows(db, identity);
    });

    it.each(["PAGE", "POST"] as const)(
      "%s retains historical missing publication dates on ordinary updates",
      async (type) => {
        const historical = await db.page.create({
          data: {
            type,
            status: "PUBLISHED",
            slug: `${slug}-legacy-${type.toLowerCase()}`,
            title: "Historical record",
            content: "",
          },
        });

        const saved = await update(
          { id: historical.id, type, actor },
          { expectedVersion: 0, title: "Edited" },
        );

        expect(saved).toMatchObject({
          status: "PUBLISHED",
          publishedAt: null,
          workingVersion: 1,
          title: "Edited",
        });
        expect(
          await db.pageRevision.findMany({ where: { pageId: historical.id } }),
        ).toMatchObject([{ authorId: actor.id, title: "Edited" }]);

        const { GET: detail } =
          type === "PAGE"
            ? await import("@/app/api/public/pages/[slug]/route")
            : await import("@/app/api/public/posts/[slug]/route");

        const anonymous = await detail(
          new Request("http://localhost/api/public"),
          {
            params: Promise.resolve({ slug: historical.slug }),
          },
        );

        expect(anonymous.status).toBe(404);
      },
    );

    it.each(["PAGE", "POST"] as const)(
      "%s reloads a draft, schedule, live save and withdrawal",
      async (type) => {
        const user = await db.user.create({
          data: { name: "Lifecycle verification" },
        });
        const publishedAt = new Date("2099-01-01T00:00:00.000Z");

        try {
          const page = await create(
            {
              type,
              status: "DRAFT",
              slug: `${slug}-lifecycle-${type.toLowerCase()}`,
              title: "Draft",
              content: "",
              excerpt: "",
              authorId: user.id,
            },
            { tagIds: [], categoryIds: [] },
            { id: user.id, role: "ADMIN" },
          );
          expect(page.publishedAt).toBeNull();
          await update(
            { id: page.id, type, actor },
            {
              expectedVersion: 0,
              status: "PUBLISHED",
              publishedAt: publishedAt.toISOString(),
            },
          );
          await update(
            { id: page.id, type, actor },
            { expectedVersion: 1, title: "Scheduled edit" },
          );
          const scheduled = await db.page.findUniqueOrThrow({
            where: { id: page.id },
          });
          expect(scheduled.publishedAt).toEqual(publishedAt);
          expect(scheduled.status).toBe("PUBLISHED");
          expect(
            await db.page.count({
              where: {
                id: page.id,
                status: "PUBLISHED",
                publishedAt: { lte: new Date() },
              },
            }),
          ).toBe(0);
          await expect(
            update(
              { id: page.id, type, actor },
              { expectedVersion: 1, title: "Stale edit" },
            ),
          ).rejects.toThrow();
          await update(
            { id: page.id, type, actor },
            { expectedVersion: 2, publishedAt: null },
          );
          const live = await db.page.findUniqueOrThrow({
            where: { id: page.id },
          });
          expect(live.publishedAt).not.toBeNull();
          expect(
            await db.page.count({
              where: {
                id: page.id,
                status: "PUBLISHED",
                publishedAt: { lte: new Date() },
              },
            }),
          ).toBe(1);
          await update(
            { id: page.id, type, actor },
            { expectedVersion: 3, status: "DRAFT" },
          );
          const withdrawn = await db.page.findUniqueOrThrow({
            where: { id: page.id },
          });
          expect(withdrawn.publishedAt).toEqual(live.publishedAt);
          expect(withdrawn.status).toBe("DRAFT");
          expect(withdrawn.title).toBe("Scheduled edit");
          expect(
            await db.page.count({
              where: { id: page.id, status: "PUBLISHED" },
            }),
          ).toBe(0);
        } finally {
          await db.page.deleteMany({ where: { authorId: user.id } });
          await db.user.delete({ where: { id: user.id } });
        }
      },
    );

    /** Make every link insert fail for the duration of one save attempt. */
    async function withInjectedLinkFailure(run: () => Promise<void>) {
      await db.$executeRaw`CREATE FUNCTION phase1_fail_links() RETURNS trigger LANGUAGE plpgsql AS 'BEGIN RAISE EXCEPTION ''injected link failure''; END'`;
      await db.$executeRaw`CREATE TRIGGER phase1_fail_links BEFORE INSERT ON "PageOnTaxonomy" FOR EACH ROW EXECUTE FUNCTION phase1_fail_links()`;

      try {
        await run();
      } finally {
        await db.$executeRaw`DROP TRIGGER phase1_fail_links ON "PageOnTaxonomy"`;
        await db.$executeRaw`DROP FUNCTION phase1_fail_links()`;
      }
    }

    /** Seed the taxonomies, author and draft shared by the link-failure scenario. */
    async function seedLinkedDraft(type: "PAGE" | "POST", slug: string) {
      const tag = await db.taxonomy.create({
        data: { type: "TAG", slug, name: "Tag" },
      });

      const category = await db.taxonomy.create({
        data: { type: "CATEGORY", slug: `${slug}-category`, name: "Category" },
      });

      const user = await db.user.create({
        data: { email: `${slug}@example.invalid`, name: "Transaction test" },
      });
      const input = {
        type,
        status: "DRAFT" as const,
        title: "Before",
        slug,
        excerpt: "",
        content: "",
        authorId: user.id,
      };

      return { tag, category, user, input };
    }

    it.each(["PAGE", "POST"] as const)(
      "%s commits links and rolls back create/update after link failure",
      async (type) => {
        const slug = `transaction-${suffix}-${type.toLowerCase()}`;
        const { tag, category, user, input } = await seedLinkedDraft(
          type,
          slug,
        );

        try {
          const page = await create(
            input,
            { tagIds: [tag.id], categoryIds: [] },
            actor,
          );
          expect(
            ContentRecordSchema.safeParse(JSON.parse(JSON.stringify(page)))
              .success,
          ).toBe(true);
          await db.pageOnTaxonomy.create({
            data: { pageId: page.id, taxonomyId: category.id },
          });
          await update(
            { id: page.id, type, actor },
            { title: "Committed", expectedVersion: 0 },
            { tagIds: [] },
          );
          expect(
            await db.pageOnTaxonomy.findMany({ where: { pageId: page.id } }),
          ).toEqual([{ pageId: page.id, taxonomyId: category.id }]);
          await expect(
            update(
              { id: page.id, type, actor },
              { title: "Invalid", expectedVersion: 1 },
              { tagIds: [category.id] },
            ),
          ).rejects.toThrow("Invalid tag IDs");
          await expect(
            create(
              { ...input, slug: `${slug}-invalid` },
              { tagIds: ["missing"], categoryIds: [] },
              actor,
            ),
          ).rejects.toThrow("Invalid tag IDs");
          await withInjectedLinkFailure(async () => {
            await expect(
              update(
                { id: page.id, type, actor },
                { title: "Should roll back", expectedVersion: 1 },
                { tagIds: [tag.id] },
              ),
            ).rejects.toThrow();
            await expect(
              create(
                { ...input, slug: `${slug}-failed` },
                { tagIds: [tag.id], categoryIds: [] },
                actor,
              ),
            ).rejects.toThrow();
          });

          expect(
            (await db.page.findUniqueOrThrow({ where: { id: page.id } })).title,
          ).toBe("Committed");
          expect(
            await db.page.count({
              where: { slug: { in: [`${slug}-failed`, `${slug}-invalid`] } },
            }),
          ).toBe(0);
          expect(
            await db.pageOnTaxonomy.findMany({ where: { pageId: page.id } }),
          ).toEqual([{ pageId: page.id, taxonomyId: category.id }]);
          expect(
            await db.pageRevision.findMany({
              where: { pageId: page.id },
              orderBy: { workingVersion: "asc" },
            }),
          ).toMatchObject([
            { authorId: user.id, title: "Before" },
            { authorId: actor.id, title: "Committed" },
          ]);
          await expect(
            create(input, { tagIds: [tag.id], categoryIds: [] }, actor),
          ).rejects.toThrow("Slug already exists");
          await update(
            { id: page.id, type, actor },
            { title: "With tags", expectedVersion: 1 },
            { tagIds: [tag.id] },
          );
          await update(
            { id: page.id, type, actor },
            { title: "Tags retained", expectedVersion: 2 },
          );
          expect(
            await db.pageOnTaxonomy.count({ where: { pageId: page.id } }),
          ).toBe(2);
        } finally {
          await db.page.deleteMany({ where: { slug: { startsWith: slug } } });
          await db.user.delete({ where: { id: user.id } });
        }
      },
    );

    it("saves tag and category links as separate sets", async () => {
      const slug = `taxonomy-${suffix}-separate-sets`;
      const { tag, category, user, input } = await seedLinkedDraft(
        "POST",
        slug,
      );

      const linkedIds = async (pageId: string) =>
        (await db.pageOnTaxonomy.findMany({ where: { pageId } }))
          .map(({ taxonomyId }) => taxonomyId)
          .sort();

      try {
        const page = await create(
          input,
          { tagIds: [tag.id], categoryIds: [category.id] },
          actor,
        );
        const target = { id: page.id, type: "POST" as const, actor };
        expect(await linkedIds(page.id)).toEqual([tag.id, category.id].sort());

        await update(
          target,
          { expectedVersion: 0, title: "Tags only" },
          {
            tagIds: [],
          },
        );
        expect(await linkedIds(page.id)).toEqual([category.id]);

        await update(
          target,
          { expectedVersion: 1, title: "Categories only" },
          {
            categoryIds: [],
          },
        );
        expect(await linkedIds(page.id)).toEqual([]);

        await update(
          target,
          { expectedVersion: 2, title: "Tag again" },
          {
            tagIds: [tag.id],
          },
        );
        await update(
          target,
          { expectedVersion: 3, title: "Category again" },
          {
            categoryIds: [category.id],
          },
        );
        expect(await linkedIds(page.id)).toEqual([tag.id, category.id].sort());

        await expect(
          update(
            target,
            { expectedVersion: 4, title: "Wrong type" },
            {
              categoryIds: [tag.id],
            },
          ),
        ).rejects.toThrow("Invalid category IDs");
        expect(await linkedIds(page.id)).toEqual([tag.id, category.id].sort());
      } finally {
        await db.page.deleteMany({ where: { slug: { startsWith: slug } } });
        await db.user.delete({ where: { id: user.id } });
      }
    });
  },
);
