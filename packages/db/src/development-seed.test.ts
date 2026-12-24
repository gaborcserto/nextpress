import { describe, expect, it, vi } from "vitest";

import { ensureDemoContent, ensureDemoMenuItems } from "./demo-content";
import { Prisma } from "../generated/prisma/client";
import {
  developmentHomepageComposition,
  developmentPages,
  developmentTaxonomies,
} from "../prisma/development-content";

import type { PrismaClient } from "../generated/prisma/client";

const { prisma, assertDevelopmentSeedAllowed } = vi.hoisted(() => ({
  assertDevelopmentSeedAllowed: vi.fn(),
  prisma: {
    taxonomy: {
      findUnique: vi.fn(),
      findUniqueOrThrow: vi.fn(),
      upsert: vi.fn(),
    },
    page: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      upsert: vi.fn(),
      updateMany: vi.fn(),
    },
    navigationItem: { aggregate: vi.fn(), upsert: vi.fn() },
    pageOnTaxonomy: { upsert: vi.fn() },
    $disconnect: vi.fn(),
  },
}));
vi.mock("./client", () => ({ prisma }));
vi.mock("./development-seed-policy", () => ({
  assertDevelopmentSeedAllowed,
}));
vi.mock("./api-environment", () => ({
  loadApiEnvironment() {
    vi.stubEnv("DATABASE_URL", "postgresql://fixture:fixture@localhost/cms");
    vi.stubEnv("ALLOW_DEVELOPMENT_CONTENT_SEED", "true");
  },
}));

/** The owner lookups the seed uses: an ID returns its slug, a slug returns its ID, and unknown records return null. */
function ownedBy(records: readonly { id: string; slug: string }[]) {
  return async ({ where }: { where: { id?: string; slug?: string } }) => {
    const record = records.find(
      (item) => item.id === where.id || item.slug === where.slug,
    );

    if (!record) {
      return null;
    }

    return where.id ? { slug: record.slug } : { id: record.id };
  };
}

describe("development seed persistence", () => {
  it("adds only demo pages flagged for a default menu, after the existing items", async () => {
    prisma.page.findMany.mockImplementation(
      async ({ where }: { where: { inHeaderMenu?: boolean } }) =>
        where.inHeaderMenu
          ? [{ id: "about" }, { id: "contact" }]
          : [{ id: "imprint" }],
    );
    prisma.navigationItem.aggregate.mockImplementation(
      async ({ where }: { where: { menuId: string } }) => ({
        _max: { position: where.menuId === "initial-header" ? 1 : null },
      }),
    );

    await ensureDemoMenuItems(prisma as unknown as PrismaClient, [
      "about",
      "contact",
      "imprint",
    ]);

    expect(prisma.navigationItem.upsert).toHaveBeenCalledTimes(3);
    expect(prisma.navigationItem.upsert).toHaveBeenCalledWith({
      where: { menuId_id: { menuId: "initial-header", id: "about" } },
      create: {
        menuId: "initial-header",
        id: "about",
        position: 2,
        kind: "content",
        value: "about",
        label: "",
      },
      update: {},
    });
    expect(prisma.navigationItem.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { menuId_id: { menuId: "initial-header", id: "contact" } },
        create: expect.objectContaining({ position: 3 }),
      }),
    );
    expect(prisma.navigationItem.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { menuId_id: { menuId: "initial-footer", id: "imprint" } },
        create: expect.objectContaining({ position: 0 }),
      }),
    );
  });

  it("never inserts menu items when no demo page was created in this run, so removed items stay removed", async () => {
    prisma.page.findMany.mockClear();
    prisma.navigationItem.upsert.mockClear();
    prisma.page.findMany.mockResolvedValue([{ id: "about" }]);

    await ensureDemoMenuItems(prisma as unknown as PrismaClient, []);

    expect(prisma.page.findMany).not.toHaveBeenCalled();
    expect(prisma.navigationItem.upsert).not.toHaveBeenCalled();
  });

  it("writes the demo Homepage composition only where the Homepage has none, so an edited Homepage survives reruns", async () => {
    // Every demo record already exists under its own slug, so the rerun reuses it and creates nothing.
    prisma.taxonomy.findUnique.mockImplementation(
      ownedBy(developmentTaxonomies),
    );
    prisma.taxonomy.findUniqueOrThrow.mockImplementation(
      async ({ where }: { where: { slug: string } }) => ({
        id: developmentTaxonomies.find((item) => item.slug === where.slug)?.id,
      }),
    );
    prisma.page.findUnique.mockImplementation(ownedBy(developmentPages));
    vi.clearAllMocks();

    try {
      await ensureDemoContent(prisma as unknown as PrismaClient);

      expect(prisma.page.updateMany).toHaveBeenCalledWith({
        where: {
          type: "PAGE",
          layout: "HOME",
          homepageComposition: { equals: Prisma.DbNull },
        },
        data: { homepageComposition: developmentHomepageComposition },
      });
      // The demo pages already exist, so no default menu item is inserted again.
      expect(prisma.navigationItem.upsert).not.toHaveBeenCalled();
    } finally {
      // Later tests expect the owner lookups to answer as they do for a fresh installation.
      prisma.taxonomy.findUnique.mockReset();
      prisma.taxonomy.findUniqueOrThrow.mockReset();
      prisma.page.findUnique.mockReset();
      vi.clearAllMocks();
    }
  });

  it("fills missing tags and links on reruns without overwriting existing content or associations", async () => {
    const originalExitCode = process.exitCode;
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("ALLOW_DEVELOPMENT_CONTENT_SEED", undefined);
    prisma.taxonomy.findUnique.mockResolvedValue(null);
    prisma.page.findUnique.mockResolvedValue(null);
    prisma.page.findMany.mockResolvedValue([]);
    prisma.navigationItem.aggregate.mockResolvedValue({
      _max: { position: null },
    });
    prisma.taxonomy.findUniqueOrThrow.mockImplementation(
      async ({ where }: { where: { slug: string } }) => {
        const taxonomy = developmentTaxonomies.find(
          ({ slug }) => slug === where.slug,
        );

        if (!taxonomy) {
          throw new Error("Unknown fixture tag");
        }

        return { id: taxonomy.id };
      },
    );

    try {
      for (let run = 0; run < 2; run++) {
        // Both CLI outcomes are reported after the seed work and disconnect.
        const seedResult = new Promise<string>((resolve, reject) => {
          log.mockImplementationOnce((message: string) => resolve(message));
          error.mockImplementation((message: string) =>
            reject(new Error(message)),
          );
        });

        vi.resetModules();
        const [, message] = await Promise.all([
          import("../prisma/seed"),
          seedResult,
        ]);

        expect(message).toMatch(/^Seed OK:/);
        expect(prisma.$disconnect).toHaveBeenCalledTimes(run + 1);
      }

      expect(prisma.taxonomy.upsert).toHaveBeenCalledTimes(
        developmentTaxonomies.length * 2,
      );

      expect(assertDevelopmentSeedAllowed).toHaveBeenCalledWith(
        expect.objectContaining({
          DATABASE_URL: "postgresql://fixture:fixture@localhost:5432/cms",
          ALLOW_DEVELOPMENT_CONTENT_SEED: "true",
        }),
      );

      for (const taxonomy of developmentTaxonomies) {
        expect(prisma.taxonomy.upsert).toHaveBeenCalledWith({
          where: { id: taxonomy.id },
          create: taxonomy,
          update: {},
        });
      }

      for (const page of developmentPages) {
        expect(prisma.page.upsert).toHaveBeenCalledWith(
          expect.objectContaining({
            where: { id: page.id },
            update: {},
          }),
        );

        for (const slug of page.taxonomies) {
          const taxonomy = developmentTaxonomies.find(
            (tag) => tag.slug === slug,
          );
          expect(taxonomy).toBeDefined();
          const link = { pageId: page.id, taxonomyId: taxonomy?.id };
          expect(prisma.pageOnTaxonomy.upsert).toHaveBeenCalledWith({
            where: { pageId_taxonomyId: link },
            create: link,
            update: {},
          });
        }
      }

      const associationCount = developmentPages.reduce(
        (count, page) => count + page.taxonomies.length,
        0,
      );
      expect(prisma.pageOnTaxonomy.upsert).toHaveBeenCalledTimes(
        associationCount * 2,
      );
    } finally {
      log.mockRestore();
      error.mockRestore();
      vi.unstubAllEnvs();
      process.exitCode = originalExitCode;
    }
  });
});
