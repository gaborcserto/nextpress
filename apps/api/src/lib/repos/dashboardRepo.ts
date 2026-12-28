import { prisma } from "@nextpress/db/src/client";
import { pageLayouts } from "@nextpress/shared/content";

import {
  contentWriteWhere,
  type ContentActor,
} from "@/lib/auth/content-access";
import {
  editorialPublicationState,
  editorialPublicationWhere,
} from "@/lib/publication";
import { resolveAvatarUrl } from "@/lib/services/profile.server";

import type { Prisma } from "@nextpress/db/generated/prisma/client";
import type { DashboardSummary } from "@nextpress/shared/api-contracts";

const contentSelect = { id: true, type: true, title: true } as const;
const recentSelect = {
  ...contentSelect,
  updatedAt: true,
  publishedAt: true,
  status: true,
  author: {
    select: { name: true, image: true, avatarMedia: { select: { url: true } } },
  },
} as const;
const listLimit = 5;
const draftListLimit = 3;

type RecentContentRow = {
  id: string;
  type: "PAGE" | "POST";
  title: string;
  updatedAt: Date;
  status: "DRAFT" | "PUBLISHED";
  publishedAt: Date | null;
  author: {
    name: string | null;
    image: string | null;
    avatarMedia: { url: string } | null;
  } | null;
};

function toRecentContent(row: RecentContentRow, now: Date) {
  const { updatedAt, status, publishedAt, author, ...item } = row;

  return {
    ...item,
    updatedAt: updatedAt.toISOString(),
    publicationState: editorialPublicationState(status, publishedAt, now),
    authorName: author?.name ?? null,
    authorImage: resolveAvatarUrl({
      image: author?.image ?? null,
      avatarMedia: author?.avatarMedia ?? null,
    }),
  };
}

export async function getDashboardSummary(
  actor: ContentActor,
  now = new Date(),
): Promise<DashboardSummary> {
  // The Homepage is edited on its own screen, so counts and content lists exclude it like the Pages list does.
  const scope: Prisma.PageWhereInput = {
    ...contentWriteWhere(actor),
    layout: { not: pageLayouts.home },
  };
  const [
    totals,
    live,
    scheduledCount,
    recent,
    drafts,
    queue,
    postsWithoutCover,
    imagesWithoutAlt,
  ] = await readDashboardSnapshot(scope, now);
  const { posts, pages, draftCount } = countCollections(totals, live);

  return {
    posts,
    pages,
    drafts: draftCount,
    scheduled: scheduledCount,
    missingPublicationDate:
      posts.total +
      pages.total -
      draftCount -
      scheduledCount -
      posts.published -
      pages.published,
    recentContent: recent.map((row) => toRecentContent(row, now)),
    recentDrafts: drafts.map((row) => toRecentContent(row, now)),
    scheduledContent: queue.flatMap(({ publishedAt, ...item }) =>
      publishedAt ? [{ ...item, publishedAt: publishedAt.toISOString() }] : [],
    ),
    contentHealth: { postsWithoutCover, imagesWithoutAlt },
  };
}

/** Published and scheduled windows share the actor scope and differ only by publication state. */
function dashboardWindows(
  scope: Prisma.PageWhereInput,
  now: Date,
): { published: Prisma.PageWhereInput; scheduled: Prisma.PageWhereInput } {
  return {
    published: { ...scope, ...editorialPublicationWhere("PUBLISHED", now) },
    scheduled: { ...scope, ...editorialPublicationWhere("SCHEDULED", now) },
  };
}

/** Counts and lists describe the same editorial snapshot during concurrent saves. */
function readDashboardSnapshot(scope: Prisma.PageWhereInput, now: Date) {
  const { published, scheduled } = dashboardWindows(scope, now);
  const totalsQuery = prisma.page.groupBy({
    by: ["type", "status"],
    where: scope,
    _count: { _all: true },
  });
  const publishedQuery = prisma.page.groupBy({
    by: ["type"],
    where: published,
    _count: { _all: true },
  });

  return prisma.$transaction(
    [
      totalsQuery,
      publishedQuery,
      prisma.page.count({ where: scheduled }),
      prisma.page.findMany({
        where: scope,
        orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
        take: listLimit,
        select: recentSelect,
      }),
      prisma.page.findMany({
        where: { ...scope, status: "DRAFT" },
        orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
        take: draftListLimit,
        select: recentSelect,
      }),
      prisma.page.findMany({
        where: scheduled,
        orderBy: [{ publishedAt: "asc" }, { id: "asc" }],
        take: listLimit,
        select: { ...contentSelect, publishedAt: true },
      }),
      prisma.page.count({
        where: { ...scope, type: "POST", coverId: null },
      }),
      prisma.media.count({
        where: {
          mime: { startsWith: "image/" },
          OR: [{ alt: null }, { alt: "" }],
        },
      }),
    ],
    { isolationLevel: "RepeatableRead" },
  );
}

function countCollections(
  totals: Awaited<ReturnType<typeof readDashboardSnapshot>>[0],
  live: Awaited<ReturnType<typeof readDashboardSnapshot>>[1],
) {
  const posts = { total: 0, published: 0 };
  const pages = { total: 0, published: 0 };
  let draftCount = 0;

  for (const row of totals) {
    const collection = row.type === "POST" ? posts : pages;
    collection.total += row._count._all;

    if (row.status === "DRAFT") {
      draftCount += row._count._all;
    }
  }

  for (const row of live) {
    const collection = row.type === "POST" ? posts : pages;
    collection.published = row._count._all;
  }

  return { posts, pages, draftCount };
}
