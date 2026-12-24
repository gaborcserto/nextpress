import {
  isPagePath,
  maxPageDepth,
  pageLayouts,
} from "@nextpress/shared/content";

import { publicPublicationWhere } from "@/lib/public/eligibility";

import type { Prisma } from "@nextpress/db";

const pathSelect = {
  id: true,
  parentId: true,
  slug: true,
  layout: true,
} as const;
type PathRow = Prisma.PageGetPayload<{ select: typeof pathSelect }>;

export async function publishedPagePaths(
  db: Prisma.TransactionClient,
  ids: string[],
  now: Date,
) {
  const rows = await loadPublishedPathRows(db, ids, now);
  const paths = new Map<string, string>();

  for (const id of ids) {
    const path = pathFor(id, rows);

    if (path) {
      paths.set(id, path);
    }
  }

  return paths;
}

/** Loads the page and its ancestors in bounded batches; a parent chain never exceeds the maximum depth. */
async function loadPublishedPathRows(
  db: Prisma.TransactionClient,
  ids: string[],
  now: Date,
) {
  const rows = new Map<string, PathRow>();
  let pending = [...new Set(ids)];

  for (let depth = 0; pending.length && depth < maxPageDepth; depth++) {
    const batch = await db.page.findMany({
      where: {
        id: { in: pending },
        type: "PAGE",
        ...publicPublicationWhere(now),
      },
      select: pathSelect,
    });
    const parents = new Set<string>();

    for (const row of batch) {
      rows.set(row.id, row);

      if (row.parentId && !rows.has(row.parentId)) {
        parents.add(row.parentId);
      }
    }

    pending = [...parents].filter((id) => !rows.has(id));
  }

  return rows;
}

/** Walks from the page to its root; a broken or over-deep chain has no public path. */
function pathFor(id: string, rows: Map<string, PathRow>): string | null {
  const segments: string[] = [];
  let row = rows.get(id);

  while (row && segments.length < maxPageDepth) {
    segments.unshift(row.slug);

    if (!row.parentId) {
      return rootPath(segments, row.layout);
    }

    row = rows.get(row.parentId);
  }

  return null;
}

function rootPath(segments: string[], layout: string) {
  if (segments.length === 1 && layout === pageLayouts.home) {
    return "/";
  }

  // Posts list pages keep one URL shape, so their canonical path and pagination base never depend on the slug.
  if (layout === pageLayouts.posts) {
    return `/pages/${segments.at(-1)}`;
  }

  return isPagePath(segments)
    ? `/${segments.join("/")}`
    : `/pages/${segments.at(-1)}`;
}
