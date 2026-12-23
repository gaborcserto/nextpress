import {
  isPagePath,
  maxPageDepth,
  pageLayouts,
} from "@nextpress/shared/content";
import { z } from "zod";

export const hierarchyPage = z.object({
  id: z.string(),
  title: z.string(),
  slug: z.string(),
  layout: z.string(),
  parentId: z.string().nullable(),
  siblingOrder: z.number().int(),
});

export type HierarchyPage = z.infer<typeof hierarchyPage>;

export const hierarchyList = z.array(hierarchyPage);
export const hierarchyEndpoint = "/api/admin/page-hierarchy";

// The page's ancestors, root first. The walk stops at the depth limit and at any cycle.
function lineage(id: string | null, pages: HierarchyPage[]) {
  const result: HierarchyPage[] = [];

  while (id && result.length < maxPageDepth) {
    const ancestor = pages.find((entry) => entry.id === id);

    if (!ancestor || result.some((entry) => entry.id === id)) {
      break;
    }

    result.unshift(ancestor);
    id = ancestor.parentId;
  }

  return result;
}

// Breadcrumb-style label for a page in a choice list, for example "Parent / Child".
export function lineageLabel(id: string, pages: HierarchyPage[]) {
  return lineage(id, pages)
    .map(({ title }) => title)
    .join(" / ");
}

// A page may move under any page that is not its own descendant.
export function parentChoices(current: HierarchyPage, pages: HierarchyPage[]) {
  return pages.filter(
    (candidate) =>
      !lineage(candidate.id, pages).some(({ id }) => id === current.id),
  );
}

export function childPages(current: HierarchyPage, pages: HierarchyPage[]) {
  return pages
    .filter((candidate) => candidate.parentId === current.id)
    .sort(
      (left, right) =>
        left.siblingOrder - right.siblingOrder ||
        left.id.localeCompare(right.id),
    );
}

// The public path the page will have under the parent currently chosen in the form.
export function previewPath(
  current: HierarchyPage,
  parentId: string,
  pages: HierarchyPage[],
  pendingSlug: string | undefined,
) {
  if (current.layout === pageLayouts.home) {
    return "/";
  }

  const segments = [
    ...lineage(parentId, pages).map(({ slug }) => slug),
    pendingSlug || current.slug,
  ];

  return isPagePath(segments)
    ? `/${segments.join("/")}`
    : `/pages/${segments.at(-1)}`;
}
