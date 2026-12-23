"use client";

import { resolvePageType } from "@nextpress/shared/content";
import useSWR from "swr";

import {
  ContentList,
  useBulkContentAction,
  useDuplicateContent,
  type ContentListItem,
} from "@/features/content/ContentList";
import { jsonFetcher } from "@/lib/api";
import { useTranslations } from "@/lib/i18n/use-translations";

import { PagePathRowsSchema, resolvePagePath } from "./page-path";
import { usePagesList, useDeletePage } from "./PagesListScreen.hooks";
import { isSystemPage } from "../system-page";

type PageRow = ReturnType<typeof usePagesList>["items"][number];

// Maps page rows to list rows; the public path comes from the hierarchy when it is known.
function toContentListItems(
  items: PageRow[],
  pagePaths: ReturnType<typeof PagePathRowsSchema.parse>,
  labels: Record<"standard" | "home" | "posts" | "gallery", string>,
): ContentListItem[] {
  return items.map((p) => ({
    id: p.id,
    workingVersion: p.workingVersion,
    title: p.title,
    authorName: p.authorName,
    typeLabel: labels[resolvePageType(p.layout ?? "STANDARD")],
    slug: p.slug,
    publicPath:
      resolvePagePath(p.id, pagePaths) ??
      (p.layout === "HOME"
        ? "/"
        : p.layout === "POSTS" && p.slug === "posts"
          ? "/posts"
          : undefined),
    systemPage: isSystemPage(p.layout, p.slug),
    status: p.status,
    canDelete:
      p.layout !== "HOME" && !(p.layout === "POSTS" && p.slug === "posts"),
    publishedAt: p.publishedAt,
    publicationState: p.publicationState,
    updatedAt: p.updatedAt,
    createdAt: p.createdAt,
    scheduledAt: p.publicationState === "SCHEDULED" ? p.publishedAt : null,
  }));
}

export default function PagesListScreen() {
  const translate = useTranslations();

  const { items, error, isLoading, mutate, pagination, query } = usePagesList();
  const { deletingId, deletePage } = useDeletePage(async () => mutate());
  const runBulkAction = useBulkContentAction("/api/pages", () => mutate());
  const duplicatePage = useDuplicateContent("/api/pages");
  const { data: pagePaths } = useSWR("/api/admin/page-hierarchy", async (url) =>
    PagePathRowsSchema.parse(await jsonFetcher<unknown>(url)),
  );

  const labels = {
    standard: translate("pages.layout.standard"),
    home: translate("pages.layout.home"),
    posts: translate("pages.layout.posts"),
    gallery: translate("pages.layout.gallery"),
  };
  const mapped = toContentListItems(items, pagePaths ?? [], labels);

  return (
    <>
      <ContentList
        heading={translate("general.navigation.pages")}
        createHref="/admin/pages/new"
        createLabel={translate("pages.createTitle")}
        editHrefAction={(id) => `/admin/pages/${id}`}
        items={mapped}
        isLoading={isLoading}
        error={error ? translate("pages.listLoadError") : undefined}
        pagination={pagination}
        query={query}
        pageTypes={labels}
        onRetryAction={() => void mutate()}
        deletingId={deletingId}
        onDeleteAction={deletePage}
        onBulkAction={runBulkAction}
        onDuplicateAction={duplicatePage}
      />
    </>
  );
}
