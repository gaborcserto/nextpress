"use client";

import { AuthorFilterNotice } from "@/features/content/AuthorFilterNotice";
import {
  ContentList,
  useBulkContentAction,
  useDuplicateContent,
  type ContentListItem,
} from "@/features/content/ContentList";
import { useTranslations } from "@/lib/i18n/use-translations";

import { usePostsList, useDeletePost } from "./PostsListScreen.hooks";

export default function PostsListScreen() {
  const translate = useTranslations();

  const { items, error, isLoading, mutate, pagination, query } = usePostsList();
  const { deletingId, deletePost } = useDeletePost(async () => mutate());
  const runBulkAction = useBulkContentAction("/api/post", () => mutate());
  const duplicatePost = useDuplicateContent("/api/post");

  const mapped: ContentListItem[] = items.map((p) => ({
    id: p.id,
    workingVersion: p.workingVersion,
    title: p.title,
    authorName: p.authorName,
    slug: p.slug,
    status: p.status,
    publishedAt: p.publishedAt,
    publicationState: p.publicationState,
    updatedAt: p.updatedAt,
    createdAt: p.createdAt,
    scheduledAt: p.publicationState === "SCHEDULED" ? p.publishedAt : null,
  }));

  return (
    <>
      <AuthorFilterNotice />
      <ContentList
        heading={translate("general.navigation.posts")}
        createHref="/admin/posts/new"
        createLabel={translate("posts.createTitle")}
        editHrefAction={(id) => `/admin/posts/${id}`}
        items={mapped}
        isLoading={isLoading}
        error={error ? translate("posts.listLoadError") : undefined}
        pagination={pagination}
        query={query}
        onRetryAction={() => void mutate()}
        deletingId={deletingId}
        onDeleteAction={deletePost}
        onBulkAction={runBulkAction}
        onDuplicateAction={duplicatePost}
        supportsTags
      />
    </>
  );
}
