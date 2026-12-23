import { readingMinutesFromContent } from "@nextpress/shared/content";
import { config } from "dotenv";
import { resolve } from "node:path";

import {
  developmentPages,
  developmentTaxonomies,
  serializeDevelopmentContent,
} from "./development-content";
import {
  PageLayout,
  PageType,
  PublishStatus,
} from "../generated/prisma/client";
import { loadApiEnvironment } from "../src/api-environment";
import { formatDatabaseTarget, resolveDatabase } from "../src/database-config";
import { assertDevelopmentSeedAllowed } from "../src/development-seed-policy";

import type { PrismaClient } from "../generated/prisma/client";

async function ensureDevelopmentContent(prisma: PrismaClient) {
  await ensureTaxonomies(prisma);
  await ensurePages(prisma);
}

async function ensureTaxonomies(prisma: PrismaClient) {
  for (const taxonomy of developmentTaxonomies) {
    const idOwner = await prisma.taxonomy.findUnique({
      where: { id: taxonomy.id },
      select: { slug: true },
    });

    const slugOwner = await prisma.taxonomy.findUnique({
      where: { slug: taxonomy.slug },
      select: { id: true },
    });

    if (idOwner && idOwner.slug !== taxonomy.slug) {
      throw new Error(
        `Development seed taxonomy ID is already owned: ${taxonomy.id}`,
      );
    }

    if (slugOwner && slugOwner.id !== taxonomy.id) {
      throw new Error(
        `Development seed taxonomy slug is already owned: ${taxonomy.slug}`,
      );
    }

    await prisma.taxonomy.upsert({
      where: { id: taxonomy.id },
      create: taxonomy,
      update: {},
    });
  }
}

async function ensurePages(prisma: PrismaClient) {
  for (const page of developmentPages) {
    const idOwner = await prisma.page.findUnique({
      where: { id: page.id },
      select: { slug: true },
    });

    const slugOwner = await prisma.page.findUnique({
      where: { slug: page.slug },
      select: { id: true },
    });

    if (idOwner && idOwner.slug !== page.slug) {
      throw new Error(
        `Development seed content ID is already owned: ${page.id}`,
      );
    }

    if (slugOwner && slugOwner.id !== page.id) {
      throw new Error(
        `Development seed content slug is already owned: ${page.slug}`,
      );
    }

    const values = pageValues(page);
    const taxonomies = {
      create: page.taxonomies.map((slug) => ({
        taxonomy: { connect: { slug } },
      })),
    };

    await prisma.page.upsert({
      where: { id: page.id },
      create: { id: page.id, ...values, taxonomies },
      update: {},
    });

    await ensurePageTaxonomies(prisma, page);
  }
}

function pageValues(page: (typeof developmentPages)[number]) {
  const serialized = serializeDevelopmentContent(page);

  return {
    type: page.type === "POST" ? PageType.POST : PageType.PAGE,
    layout: PageLayout.STANDARD,
    status:
      page.status === "PUBLISHED"
        ? PublishStatus.PUBLISHED
        : PublishStatus.DRAFT,
    slug: page.slug,
    title: page.title,
    excerpt: serialized.excerpt,
    content: serialized.content,
    readingMinutes: readingMinutesFromContent(serialized.content),
    publishedAt: page.publishedAt,
    inHeaderMenu: page.inHeaderMenu ?? false,
    inFooterMenu: page.inFooterMenu ?? false,
  };
}

// Fill missing associations without replacing locally edited content or tags.
async function ensurePageTaxonomies(
  prisma: PrismaClient,
  page: (typeof developmentPages)[number],
) {
  for (const slug of page.taxonomies) {
    const taxonomy = await prisma.taxonomy.findUniqueOrThrow({
      where: { slug },
      select: { id: true },
    });
    await prisma.pageOnTaxonomy.upsert({
      where: {
        pageId_taxonomyId: { pageId: page.id, taxonomyId: taxonomy.id },
      },
      create: { pageId: page.id, taxonomyId: taxonomy.id },
      update: {},
    });
  }
}

loadApiEnvironment();
const seedOptions: NodeJS.ProcessEnv = {};
config({
  path: resolve(__dirname, "../.env"),
  processEnv: seedOptions,
  quiet: true,
});
const { connectionString, target } = resolveDatabase(process.env);
assertDevelopmentSeedAllowed({
  ...process.env,
  DATABASE_URL: connectionString,
  ALLOW_DEVELOPMENT_CONTENT_SEED:
    process.env.ALLOW_DEVELOPMENT_CONTENT_SEED ??
    seedOptions.ALLOW_DEVELOPMENT_CONTENT_SEED,
});
console.info(
  `Development seed database target: ${formatDatabaseTarget(target)}`,
);

async function seedDevelopmentContent() {
  const { prisma } = await import("../src/client");

  try {
    await ensureDevelopmentContent(prisma);
  } finally {
    await prisma.$disconnect();
  }
}

seedDevelopmentContent()
  .then(() => {
    console.log(
      `Seed OK: ${developmentPages.length} development pages/posts and ${developmentTaxonomies.length} tags`,
    );
  })
  .catch(() => {
    console.error("Development content seeding failed");
    process.exitCode = 1;
  });
