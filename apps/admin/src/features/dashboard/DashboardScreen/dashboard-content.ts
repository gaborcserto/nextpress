import type { DashboardSummary } from "@nextpress/shared/api-contracts";

export type DashboardContentItem = DashboardSummary["recentContent"][number];

export function editorPath(item: Pick<DashboardContentItem, "id" | "type">) {
  return `/admin/${item.type === "POST" ? "posts" : "pages"}/${item.id}`;
}

/** The Scheduled filter of the matching content list. */
export function scheduledListPath(type: DashboardContentItem["type"]) {
  return `/admin/${type === "POST" ? "posts" : "pages"}?status=SCHEDULED`;
}

export function authorInitials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}
