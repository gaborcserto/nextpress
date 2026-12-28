import { prisma } from "@nextpress/db/src/client";

import { contentReadWhere, type ContentActor } from "@/lib/auth/content-access";
import { editorialPublicationWhere } from "@/lib/publication";

import { administrativeListScope } from "./page-queries";

import type { Prisma } from "@nextpress/db/generated/prisma/client";
import type { AuthorContentStats } from "@nextpress/shared/api-contracts";

const emptyStats: AuthorContentStats = { posts: 0, pages: 0, drafts: 0 };

/**
 * Content counts per author, using the same scope and publication rules as the author-filtered lists
 * they link to (Posts: published posts; Pages: published pages; Drafts: draft posts). Each count is
 * restricted to what the viewer may read, so a count never exceeds the linked list.
 */
export async function authorContentStats(
  authorIds: readonly string[],
  actor: ContentActor | null | undefined,
  now = new Date(),
): Promise<Map<string, AuthorContentStats>> {
  const stats = new Map<string, AuthorContentStats>();

  if (authorIds.length === 0) {
    return stats;
  }

  const authorScope: Prisma.PageWhereInput = {
    authorId: { in: [...authorIds] },
  };
  const readable = contentReadWhere(actor, now);

  const countBy = (where: Prisma.PageWhereInput) =>
    prisma.page.groupBy({
      by: ["authorId"],
      where: { AND: [authorScope, readable, where] },
      _count: { _all: true },
    });

  const [posts, pages, drafts] = await Promise.all([
    countBy({
      type: "POST",
      ...editorialPublicationWhere("PUBLISHED", now),
    }),
    countBy({
      type: "PAGE",
      ...administrativeListScope("PAGE"),
      ...editorialPublicationWhere("PUBLISHED", now),
    }),
    countBy({
      type: "POST",
      ...editorialPublicationWhere("DRAFT", now),
    }),
  ]);

  for (const authorId of authorIds) {
    stats.set(authorId, { ...emptyStats });
  }

  for (const row of posts) {
    updateStat(stats, row.authorId, "posts", row._count._all);
  }

  for (const row of pages) {
    updateStat(stats, row.authorId, "pages", row._count._all);
  }

  for (const row of drafts) {
    updateStat(stats, row.authorId, "drafts", row._count._all);
  }

  return stats;
}

function updateStat(
  stats: Map<string, AuthorContentStats>,
  authorId: string | null,
  key: keyof AuthorContentStats,
  value: number,
) {
  const current = authorId ? stats.get(authorId) : undefined;

  if (current) {
    current[key] = value;
  }
}
