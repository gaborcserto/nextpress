import "server-only";

import { prisma, type Prisma } from "@nextpress/db";
import {
  maxMenuDepth,
  maxMenuItems,
  NavigationHrefSchema,
} from "@nextpress/shared/api-contracts";
import { pageLayouts } from "@nextpress/shared/content";

import { publishedPagePaths } from "@/lib/repos/page-hierarchy";

import { publicPublicationWhere } from "./eligibility";

import type { PublicMenuItem } from "@nextpress/shared/api-contracts";

type Destination = { href: string; label: string };
type ContentRow = {
  id: string;
  title: string;
  slug: string;
  type: string;
  layout: string;
};
type TaxonomyRow = { id: string; type: string; slug: string; name: string };
type MenuItemRow = {
  id: string;
  parentId: string | null;
  kind: string;
  value: string;
  label: string;
  newTab: boolean;
  visible?: boolean;
};
type MenuAssignment = {
  location: "header" | "footer" | "sidebar";
  menu: { items: MenuItemRow[] };
};

export async function getPublicMenus() {
  return prisma.$transaction(
    async (tx) => {
      const assignments = await findNavigationAssignments(tx);
      const items = assignments.flatMap(({ menu }) => menu.items);
      const now = new Date();

      const content = await tx.page.findMany({
        where: {
          id: { in: itemValues(items, "content") },
          ...publicPublicationWhere(now),
        },
        select: { id: true, title: true, slug: true, type: true, layout: true },
      });

      const taxonomies = await tx.taxonomy.findMany({
        where: {
          id: { in: itemValues(items, "taxonomy") },
          type: { in: ["CATEGORY", "TAG"] },
        },
        select: { id: true, type: true, slug: true, name: true },
      });

      const paths = await publishedPagePaths(
        tx,
        content
          .filter(
            (row) => row.type === "PAGE" && row.layout !== pageLayouts.posts,
          )
          .map(({ id }) => id),
        now,
      );

      return navigationMenus(
        assignments,
        navigationDestinations(content, taxonomies, paths),
      );
    },
    { isolationLevel: "RepeatableRead" },
  );
}

async function findNavigationAssignments(
  tx: Prisma.TransactionClient,
): Promise<MenuAssignment[]> {
  return tx.navigationAssignment.findMany({
    include: {
      menu: {
        select: {
          items: {
            orderBy: [{ position: "asc" }, { id: "asc" }],
            take: maxMenuItems,
          },
        },
      },
    },
  });
}

function itemValues(items: MenuItemRow[], kind: "content" | "taxonomy") {
  return items.filter((item) => item.kind === kind).map((item) => item.value);
}

/** Where each managed menu item points, keyed like the item's kind and value. */
function navigationDestinations(
  content: ContentRow[],
  taxonomies: TaxonomyRow[],
  paths: Map<string, string>,
) {
  const destinations = new Map<string, Destination>();

  for (const row of content) {
    const href =
      row.type === "POST"
        ? `/posts/${row.slug}`
        : row.layout === pageLayouts.posts
          ? "/posts"
          : paths.get(row.id);

    if (href) {
      destinations.set(`content:${row.id}`, { href, label: row.title });
    }
  }

  for (const row of taxonomies) {
    const base = row.type === "CATEGORY" ? "/categories" : "/tags";
    destinations.set(`taxonomy:${row.id}`, {
      href: `${base}/${row.slug}`,
      label: row.name,
    });
  }

  return destinations;
}

function navigationMenus(
  assignments: MenuAssignment[],
  destinations: Map<string, Destination>,
) {
  const menus: Record<"header" | "footer" | "sidebar", PublicMenuItem[]> = {
    header: [],
    footer: [],
    sidebar: [],
  };

  for (const { location, menu } of assignments) {
    appendMenuItems(
      { output: menus[location], items: menu.items, destinations },
      null,
      null,
      1,
    );
  }

  return menus;
}

/** Depth-first output of visible items that resolve to a permitted destination. */
function appendMenuItems(
  context: {
    output: PublicMenuItem[];
    items: MenuItemRow[];
    destinations: Map<string, Destination>;
  },
  parentId: string | null,
  parent: number | null,
  depth: number,
) {
  if (depth > maxMenuDepth) {
    return;
  }

  for (const item of context.items) {
    if (item.parentId !== parentId || item.visible === false) {
      continue;
    }

    const managed = item.kind === "content" || item.kind === "taxonomy";
    const target = context.destinations.get(`${item.kind}:${item.value}`);

    if (managed && !target) {
      continue;
    }

    const href = item.kind === "group" ? null : (target?.href ?? item.value);

    if (href !== null && !NavigationHrefSchema.safeParse(href).success) {
      continue;
    }

    const index = context.output.length;
    context.output.push({
      parent,
      href,
      label: item.label || target?.label || href || "",
      newTab: item.newTab,
    });
    appendMenuItems(context, item.id, index, depth + 1);

    if (href === null && context.output.length === index + 1) {
      context.output.pop();
    }
  }
}
