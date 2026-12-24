import { readingMinutesFromContent } from "@nextpress/shared/content";

import {
  Prisma,
  PageLayout,
  PageType,
  PublishStatus,
} from "../generated/prisma/client";
import {
  developmentHomepageComposition,
  developmentPages,
  developmentTaxonomies,
  serializeDevelopmentContent,
} from "../prisma/development-content";

import type { PrismaClient } from "../generated/prisma/client";

type DemoPage = (typeof developmentPages)[number];

/**
 * Creates the demo tags and pages without replacing records that were edited locally. Menu items
 * are added only for demo pages this run creates, so an item an editor removed is never restored.
 */
export async function ensureDemoContent(prisma: PrismaClient) {
  await ensureTaxonomies(prisma);
  const createdPageIds = await ensurePages(prisma);
  await ensureDemoMenuItems(prisma, createdPageIds);
  await ensureDemoHomepageComposition(prisma);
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
      throw new Error(`Demo taxonomy ID is already owned: ${taxonomy.id}`);
    }

    if (slugOwner && slugOwner.id !== taxonomy.id) {
      throw new Error(`Demo taxonomy slug is already owned: ${taxonomy.slug}`);
    }

    await prisma.taxonomy.upsert({
      where: { id: taxonomy.id },
      create: taxonomy,
      update: {},
    });
  }
}

async function ensurePages(prisma: PrismaClient): Promise<string[]> {
  const createdPageIds: string[] = [];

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
      throw new Error(`Demo content ID is already owned: ${page.id}`);
    }

    if (slugOwner && slugOwner.id !== page.id) {
      throw new Error(`Demo content slug is already owned: ${page.slug}`);
    }

    const taxonomies = {
      create: page.taxonomies.map((slug) => ({
        taxonomy: { connect: { slug } },
      })),
    };

    if (!idOwner) {
      createdPageIds.push(page.id);
    }

    await prisma.page.upsert({
      where: { id: page.id },
      create: { id: page.id, ...pageValues(page), taxonomies },
      update: {},
    });

    await ensurePageTaxonomies(prisma, page);
  }

  return createdPageIds;
}

/**
 * The demo Homepage shows its sections only while its composition is still the default. A Homepage
 * an editor has already configured keeps its composition on every rerun.
 */
async function ensureDemoHomepageComposition(prisma: PrismaClient) {
  await prisma.page.updateMany({
    where: {
      type: PageType.PAGE,
      layout: PageLayout.HOME,
      homepageComposition: { equals: Prisma.DbNull },
    },
    data: { homepageComposition: developmentHomepageComposition },
  });
}

// Demo pages created in this run and flagged for a default menu become content items after the existing items.
export async function ensureDemoMenuItems(
  prisma: PrismaClient,
  pageIds: readonly string[],
) {
  if (pageIds.length === 0) {
    return;
  }

  const menus = [
    { menuId: "initial-header", flag: "inHeaderMenu" },
    { menuId: "initial-footer", flag: "inFooterMenu" },
  ] as const;

  for (const { menuId, flag } of menus) {
    const pages = await prisma.page.findMany({
      where: { type: PageType.PAGE, id: { in: [...pageIds] }, [flag]: true },
      orderBy: [{ title: "asc" }, { slug: "asc" }],
      select: { id: true },
    });

    const highest = await prisma.navigationItem.aggregate({
      where: { menuId },
      _max: { position: true },
    });

    let position = (highest._max.position ?? -1) + 1;

    for (const page of pages) {
      await prisma.navigationItem.upsert({
        where: { menuId_id: { menuId, id: page.id } },
        create: {
          menuId,
          id: page.id,
          position,
          kind: "content",
          value: page.id,
          label: "",
        },
        update: {},
      });
      position += 1;
    }
  }
}

function pageValues(page: DemoPage) {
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
async function ensurePageTaxonomies(prisma: PrismaClient, page: DemoPage) {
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
