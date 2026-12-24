// @vitest-environment node

import { Prisma } from "@nextpress/db/generated/prisma/client";
import { pageLayouts } from "@nextpress/shared/content";
import { DEFAULT_HOMEPAGE_SETTINGS } from "@nextpress/shared/homepage-settings";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { disposableDatabaseName } from "../testing/disposable-database";
import { verifyDisposableDatabase } from "../testing/docker-database";
import { withVacatedHomepageSlot } from "../testing/homepage-slot";

import type { ContentActor } from "@/lib/auth/content-access";

const testUrl = process.env.NEXTPRESS_CONTENT_TEST_DATABASE_URL;
const prefix = `homepage-protection-${randomUUID()}`;

type Services = {
  updateContent: typeof import("./content-mutations.server").updateContentService;
  createContent: typeof import("./content-mutations.server").createContentService;
  deletePage: typeof import("./page.server").deletePageService;
  applyBulk: typeof import("./content-bulk.server").applyBulkContentService;
  ensureHomepage: typeof import("./system-homepage").ensureSystemHomepage;
};

// Runs against the guarded disposable cluster only. The suite creates its own pages under one
// slug prefix and removes them afterwards; the Homepage row is restored to its original state.
describe.skipIf(!testUrl)(
  "Homepage protections on service and database paths",
  () => {
    let db: typeof import("@nextpress/db/src/client").prisma;
    let services: Services;
    let admin: ContentActor;
    let homeId: string;
    let original: {
      status: "DRAFT" | "PUBLISHED";
      publishedAt: Date | null;
      homepageComposition: Prisma.JsonValue | null;
    };

    beforeAll(async () => {
      const { prisma } = await import("@nextpress/db/src/client");

      await verifyDisposableDatabase(
        disposableDatabaseName(testUrl, process.env.DATABASE_URL, "content"),
        prisma,
      );
      db = prisma;

      const mutations = await import("./content-mutations.server");
      const { deletePageService } = await import("./page.server");
      const { applyBulkContentService } = await import("./content-bulk.server");
      const { ensureSystemHomepage } = await import("./system-homepage");
      services = {
        updateContent: mutations.updateContentService,
        createContent: mutations.createContentService,
        deletePage: deletePageService,
        applyBulk: applyBulkContentService,
        ensureHomepage: ensureSystemHomepage,
      };

      const user = await db.user.create({
        data: {
          id: `${prefix}-admin`,
          name: "Homepage protection admin",
          email: `${prefix}-admin@example.test`,
        },
      });
      admin = { id: user.id, role: "ADMIN" };

      homeId = await services.ensureHomepage();

      const row = await db.page.findUniqueOrThrow({
        where: { id: homeId },
        select: {
          status: true,
          publishedAt: true,
          homepageComposition: true,
        },
      });
      original = row;

      if (row.status !== "PUBLISHED") {
        await db.page.update({
          where: { id: homeId },
          data: { status: "PUBLISHED", publishedAt: new Date() },
        });
      }
    });

    afterAll(async () => {
      if (!db) {
        return;
      }

      await verifyDisposableDatabase(
        disposableDatabaseName(testUrl, process.env.DATABASE_URL, "content"),
        db,
      );
      await db.page.deleteMany({
        where: { slug: { startsWith: prefix }, NOT: { id: homeId } },
      });

      // The Homepage stays: working-draft rows reference it, and the cluster is destroyed at run end.
      await db.page.update({
        where: { id: homeId },
        data: {
          status: original.status,
          publishedAt: original.publishedAt,
          homepageComposition: jsonOrDbNull(original.homepageComposition),
        },
      });

      await db.user.deleteMany({ where: { id: { startsWith: prefix } } });
      await db.$disconnect();
    });

    /** A JSON column that was null must be written as the database null, not skipped. */
    function jsonOrDbNull(value: Prisma.JsonValue | null) {
      return value === null ? Prisma.DbNull : (value as Prisma.InputJsonValue);
    }

    async function currentRow(id: string) {
      return db.page.findUniqueOrThrow({
        where: { id },
        select: {
          status: true,
          layout: true,
          workingVersion: true,
          homepageComposition: true,
        },
      });
    }

    async function createStandardPage(name: string) {
      const created = await db.page.create({
        data: {
          type: "PAGE",
          layout: pageLayouts.standard,
          status: "PUBLISHED",
          publishedAt: new Date("2020-01-01T00:00:00Z"),
          content: "",
          title: `Standard ${name}`,
          slug: `${prefix}-${name}`,
        },
      });

      return created.id;
    }

    it("keeps the Homepage published: a draft status through an ordinary update is refused and nothing changes", async () => {
      const before = await currentRow(homeId);

      await expect(
        services.updateContent(
          "PAGE",
          homeId,
          { expectedVersion: before.workingVersion, status: "DRAFT" },
          admin,
        ),
      ).rejects.toMatchObject({ code: "PROTECTED_HOMEPAGE_STATUS" });

      expect((await currentRow(homeId)).status).toBe("PUBLISHED");
    });

    it("refuses to change the Homepage's page type and keeps its layout", async () => {
      const before = await currentRow(homeId);

      await expect(
        services.updateContent(
          "PAGE",
          homeId,
          {
            expectedVersion: before.workingVersion,
            layout: pageLayouts.standard,
          },
          admin,
        ),
      ).rejects.toThrow("The Homepage cannot change its page type.");

      expect((await currentRow(homeId)).layout).toBe(pageLayouts.home);
    });

    it("refuses to delete the Homepage", async () => {
      await expect(services.deletePage(homeId, admin)).rejects.toThrow(
        "Protected system pages cannot be deleted.",
      );

      expect(
        await db.page.findUnique({ where: { id: homeId } }),
      ).not.toBeNull();
    });

    it("reports the Homepage as protected in a bulk draft action and leaves it published", async () => {
      const before = await currentRow(homeId);

      const result = await services.applyBulk(
        "PAGE",
        {
          action: "draft",
          items: [{ id: homeId, expectedVersion: before.workingVersion }],
        },
        admin,
      );

      expect(result.results).toEqual([
        { id: homeId, outcome: "failed", code: "protected" },
      ]);
      expect((await currentRow(homeId)).status).toBe("PUBLISHED");
    });

    it("refuses to create the Homepage through the service, even when its slot is free", () =>
      withVacatedHomepageSlot(db, async () => {
        await expect(
          services.createContent(
            "PAGE",
            {
              type: "PAGE",
              status: "DRAFT",
              layout: pageLayouts.home,
              slug: `${prefix}-second-home`,
              title: "Second homepage",
              tagIds: [],
            },
            admin,
          ),
        ).rejects.toMatchObject({ code: "PROTECTED_SYSTEM_PAGE_IDENTITY" });
        expect(
          await db.page.count({
            where: { type: "PAGE", layout: pageLayouts.home },
          }),
        ).toBe(0);
      }));

    it("admits exactly one Homepage when concurrent inserts race for an empty slot", () =>
      withVacatedHomepageSlot(db, async () => {
        const attempts = await Promise.allSettled(
          Array.from({ length: 4 }, (_, index) =>
            db.page.create({
              data: {
                type: "PAGE",
                layout: pageLayouts.home,
                status: "DRAFT",
                content: "",
                title: `Race ${index}`,
                slug: `${prefix}-race-${index}`,
              },
            }),
          ),
        );

        expect(
          attempts.filter((attempt) => attempt.status === "fulfilled"),
        ).toHaveLength(1);
        const rejected = attempts.filter(
          (attempt) => attempt.status === "rejected",
        );
        expect(rejected).toHaveLength(3);

        for (const attempt of rejected) {
          expect(attempt.reason).toMatchObject({ code: "P2002" });
        }

        expect(
          await db.page.count({
            where: { type: "PAGE", layout: pageLayouts.home },
          }),
        ).toBe(1);
      }));

    it("admits exactly one Homepage when concurrent layout changes race for an empty slot", () =>
      withVacatedHomepageSlot(db, async () => {
        const candidates = await Promise.all(
          [0, 1, 2].map((index) => createStandardPage(`race-layout-${index}`)),
        );

        const attempts = await Promise.allSettled(
          candidates.map((id) =>
            db.page.update({
              where: { id },
              data: { layout: pageLayouts.home },
            }),
          ),
        );

        expect(
          attempts.filter((attempt) => attempt.status === "fulfilled"),
        ).toHaveLength(1);

        for (const attempt of attempts) {
          if (attempt.status === "rejected") {
            expect(attempt.reason).toMatchObject({ code: "P2002" });
          }
        }

        expect(
          await db.page.count({
            where: { type: "PAGE", layout: pageLayouts.home },
          }),
        ).toBe(1);
      }));

    it("returns one Homepage to concurrent initializers and creates no duplicate", () =>
      withVacatedHomepageSlot(db, async () => {
        const attempts = await Promise.allSettled(
          Array.from({ length: 4 }, () => services.ensureHomepage()),
        );

        const homes = await db.page.findMany({
          where: { type: "PAGE", layout: pageLayouts.home },
          select: { id: true },
        });

        expect(homes).toHaveLength(1);

        for (const attempt of attempts) {
          expect(attempt).toEqual({
            status: "fulfilled",
            value: homes[0]?.id,
          });
        }
      }));

    it("refuses to delete or change the layout of the selected base page until the base changes", async () => {
      const base = await createStandardPage("base-page");
      const homeBefore = await currentRow(homeId);

      try {
        await db.page.update({
          where: { id: homeId },
          data: {
            homepageComposition: {
              ...DEFAULT_HOMEPAGE_SETTINGS,
              base: {
                mode: "page",
                pageId: base,
                latest: DEFAULT_HOMEPAGE_SETTINGS.base.latest,
              },
            },
          },
        });

        await expect(services.deletePage(base, admin)).rejects.toMatchObject({
          code: "HOMEPAGE_BASE_IN_USE",
        });

        const basePage = await db.page.findUniqueOrThrow({
          where: { id: base },
          select: { workingVersion: true },
        });
        await expect(
          services.updateContent(
            "PAGE",
            base,
            {
              expectedVersion: basePage.workingVersion,
              layout: pageLayouts.gallery,
            },
            admin,
          ),
        ).rejects.toMatchObject({ code: "HOMEPAGE_BASE_IN_USE" });

        expect(
          (await db.page.findUniqueOrThrow({ where: { id: base } })).layout,
        ).toBe(pageLayouts.standard);

        await db.page.update({
          where: { id: homeId },
          data: { homepageComposition: DEFAULT_HOMEPAGE_SETTINGS },
        });

        await expect(services.deletePage(base, admin)).resolves.toBeUndefined();
      } finally {
        await db.page.update({
          where: { id: homeId },
          data: {
            homepageComposition: jsonOrDbNull(homeBefore.homepageComposition),
          },
        });
      }
    });

    it("keeps only the references that are still public when a Homepage is published", async () => {
      const now = new Date();
      const publishedPost = await db.page.create({
        data: {
          type: "POST",
          layout: pageLayouts.standard,
          status: "PUBLISHED",
          publishedAt: new Date("2020-01-01T00:00:00Z"),
          content: "",
          title: "Published post",
          slug: `${prefix}-kept-post`,
        },
      });

      const draftPost = await db.page.create({
        data: {
          type: "POST",
          layout: pageLayouts.standard,
          status: "DRAFT",
          content: "",
          title: "Draft post",
          slug: `${prefix}-draft-post`,
        },
      });

      const draftBase = await db.page.create({
        data: {
          type: "PAGE",
          layout: pageLayouts.standard,
          status: "DRAFT",
          content: "",
          title: "Draft base",
          slug: `${prefix}-draft-base`,
        },
      });

      const missingCategory = randomUUID();

      const { withPublicReferences } =
        await import("./homepage-composition.server");

      const result = await db.$transaction((tx) =>
        withPublicReferences(
          tx,
          {
            ...DEFAULT_HOMEPAGE_SETTINGS,
            featured: {
              ...DEFAULT_HOMEPAGE_SETTINGS.featured,
              enabled: true,
              postIds: [publishedPost.id, draftPost.id],
            },
            categories: {
              enabled: true,
              categoryIds: [missingCategory],
            },
            base: {
              mode: "page",
              pageId: draftBase.id,
              latest: DEFAULT_HOMEPAGE_SETTINGS.base.latest,
            },
          },
          now,
        ),
      );

      expect(result.composition.featured.postIds).toEqual([publishedPost.id]);
      expect(result.composition.categories.categoryIds).toEqual([]);
      expect(result.composition.base).toEqual({
        mode: "latest",
        pageId: null,
        latest: DEFAULT_HOMEPAGE_SETTINGS.base.latest,
      });
      expect(result.removed).toEqual(
        expect.arrayContaining([
          { kind: "story", id: draftPost.id },
          { kind: "category", id: missingCategory },
          { kind: "basePage", id: draftBase.id },
        ]),
      );
    });

    it("stores only public references when a direct Homepage save publishes, and reports the removal", async () => {
      const draftStory = await db.page.create({
        data: {
          type: "POST",
          layout: pageLayouts.standard,
          status: "DRAFT",
          content: "",
          title: "Draft story",
          slug: `${prefix}-direct-draft-story`,
        },
      });

      const row = await currentRow(homeId);

      const updated = await services.updateContent(
        "PAGE",
        homeId,
        {
          expectedVersion: row.workingVersion,
          homepageComposition: {
            ...DEFAULT_HOMEPAGE_SETTINGS,
            featured: {
              ...DEFAULT_HOMEPAGE_SETTINGS.featured,
              enabled: true,
              postIds: [draftStory.id],
            },
          },
        },
        admin,
      );

      expect(updated).toMatchObject({
        homepagePublication: { removedReferences: 1, baseFellBack: false },
      });
      const stored = await db.page.findUniqueOrThrow({
        where: { id: homeId },
        select: { homepageComposition: true },
      });
      expect(
        (stored.homepageComposition as { featured: { postIds: string[] } })
          .featured.postIds,
      ).toEqual([]);
    });
  },
);
