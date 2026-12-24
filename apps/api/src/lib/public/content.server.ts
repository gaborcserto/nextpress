import "server-only";

import { prisma } from "@nextpress/db";
import { ContentSlugSchema, pageLayouts } from "@nextpress/shared/content";

import { publishedPagePaths } from "@/lib/repos/page-hierarchy";
import { isHomepageBaseSelected } from "@/lib/settings/homepage-settings.server";

import { publicPublicationWhere } from "./eligibility";
import {
  projectPublicContent,
  projectPublicPage,
  publicContentSelect,
  publicPageNavigationSelect,
  publicPageSelect,
  type PublicPageNavigation,
  type PublicPageNavigationRow,
  type PublicPublishedPage,
  type PublicPublishedPost,
} from "./public-content-projection.server";

export async function getPublishedPost(
  slug: string,
): Promise<PublicPublishedPost | null> {
  if (!ContentSlugSchema.safeParse(slug).success || slug !== slug.trim()) {
    return null;
  }

  const row = await prisma.page.findFirst({
    where: {
      slug,
      type: "POST",
      ...publicPublicationWhere(new Date()),
    },
    select: publicContentSelect,
  });

  if (!row?.publishedAt) {
    return null;
  }

  return projectPublicContent(row);
}

/** Static pages use the same strict publication boundary as public posts. */
export async function getPublishedPage(
  slug: string,
  expectedPath?: string,
): Promise<PublicPublishedPage | null> {
  if (!ContentSlugSchema.safeParse(slug).success || slug !== slug.trim()) {
    return null;
  }

  const now = new Date();
  const match = await prisma.$transaction(
    async (tx) => {
      const row = await tx.page.findFirst({
        where: { slug, type: "PAGE", ...publicPublicationWhere(now) },
        select: publicPageSelect,
      });

      if (!row?.publishedAt) {
        return null;
      }

      const paths = await publishedPagePaths(tx, [row.id], now);
      const canonicalPath = paths.get(row.id);

      return canonicalPath && (!expectedPath || expectedPath === canonicalPath)
        ? { row, canonicalPath }
        : null;
    },
    { isolationLevel: "RepeatableRead" },
  );

  if (!match) {
    return null;
  }

  // The selected Homepage base is shown on the Homepage only. Its own URL redirects there.
  const isBase = await isHomepageBaseSelected(match.row.id, now);

  return {
    ...(await projectPublicPage(match.row)),
    canonicalPath: match.canonicalPath,
    ...(isBase ? { redirectTo: "/" as const } : {}),
  };
}

export async function getPublishedHome(): Promise<PublicPublishedPage | null> {
  const row = await prisma.page.findFirst({
    where: {
      type: "PAGE",
      layout: pageLayouts.home,
      ...publicPublicationWhere(new Date()),
    },
    select: publicPageSelect,
  });

  return row?.publishedAt ? projectPublicPage(row) : null;
}

/** Navigation is selected only from pages currently available to the public. */
export async function getPublicPageNavigation(): Promise<PublicPageNavigation> {
  const rows = await prisma.page.findMany({
    where: {
      type: "PAGE",
      ...publicPublicationWhere(new Date()),
      OR: [{ inHeaderMenu: true }, { inFooterMenu: true }],
    },
    // The model has no menu position; title and slug give stable alphabetical ordering.
    orderBy: [{ title: "asc" }, { slug: "asc" }],
    select: publicPageNavigationSelect,
  });

  const project = ({ slug, title }: PublicPageNavigationRow) => ({
    slug,
    title,
  });

  return {
    header: rows.filter(({ inHeaderMenu }) => inHeaderMenu).map(project),
    footer: rows.filter(({ inFooterMenu }) => inFooterMenu).map(project),
  };
}

/** Clamps untrusted pagination to the public bounds shared by every list endpoint. */
