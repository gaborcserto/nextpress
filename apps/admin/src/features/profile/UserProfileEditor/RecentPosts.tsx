"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { FaImage } from "react-icons/fa6";
import useSWR from "swr";

import { fetchPostList } from "@/features/posts/PostsListScreen/postListFetcher";
import { useFormatter } from "@/lib/i18n/use-translations";
import { libraryMediaUrl } from "@/lib/media/library-url";
import { safeImageUrl } from "@/lib/security/image-url";
import { Section } from "@/ui/primitives";

import type { AdminTranslate } from "@/lib/i18n/messages";

const recentLimit = 5;

// The author's latest posts from the same endpoint the Posts list uses, so the rows match that list.
export function RecentPosts({
  authorId,
  translate,
}: {
  authorId: string;
  translate: AdminTranslate;
}) {
  const format = useFormatter();
  const author = encodeURIComponent(authorId);
  const listUrl = `/api/post?authorId=${author}&limit=${recentLimit}&sort=updatedAt&direction=desc`;
  const { data, error, isLoading } = useSWR(listUrl, fetchPostList);
  const items = data?.items ?? [];

  return (
    <Section
      title={translate("profile.recentPosts")}
      className="shadow-(--shadow-rail) [&>header]:bg-(--surface-toolbar)"
    >
      {isLoading && (
        <p role="status" className="text-sm text-(--text-muted)">
          {translate("users.loading")}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm">
          {translate("posts.listLoadError")}
        </p>
      )}
      {!isLoading && !error && items.length === 0 && (
        <p className="text-sm text-(--text-muted)">
          {translate("profile.noRecentPosts")}
        </p>
      )}
      {items.length > 0 && (
        <ul className="grid gap-4">
          {items.map((item) => {
            const date = item.publishedAt ?? item.updatedAt;
            // Library covers record `/media/<id>`; the Admin reads that asset through the API route.
            const cover = item.cover
              ? safeImageUrl(libraryMediaUrl(item.cover.url))
              : null;

            return (
              <li key={item.id} className="flex min-w-0 items-center gap-3">
                <PostThumbnail src={cover} alt={item.cover?.alt ?? ""} />
                <span className="grid min-w-0 gap-0.5">
                  {/* The list endpoint already applies read rules, so every row it returns may open in the editor. */}
                  <Link
                    href={`/admin/posts/${encodeURIComponent(item.id)}`}
                    className="truncate text-sm font-medium"
                  >
                    {item.title || item.slug}
                  </Link>
                  <span className="text-xs text-(--text-muted)">
                    {date
                      ? format.date(new Date(date), { dateStyle: "medium" })
                      : ""}
                    {" · "}
                    {translate(statusKey(item.publicationState))}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-4">
        <Link
          href={`/admin/posts?authorId=${author}`}
          className="text-sm font-medium underline underline-offset-2"
        >
          {translate("profile.viewAllPosts")}
        </Link>
      </p>
    </Section>
  );
}

// A compact landscape crop. A missing or failed image shows a neutral placeholder instead of broken alt text.
function PostThumbnail({ src, alt }: { src: string | null; alt: string }) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <span
        aria-hidden="true"
        className="grid aspect-[4/3] w-16 shrink-0 place-items-center rounded-md border border-(--surface-border) bg-(--surface-subtle) text-(--text-muted)"
      >
        <FaImage />
      </span>
    );
  }

  return (
    <span className="relative block aspect-[4/3] w-16 shrink-0 overflow-hidden rounded-md border border-(--surface-border) bg-(--surface-subtle)">
      <Image
        src={src}
        alt={alt}
        fill
        sizes="64px"
        unoptimized
        className="object-cover"
        onError={() => setFailed(true)}
      />
    </span>
  );
}

function statusKey(
  state: "DRAFT" | "PUBLISHED" | "SCHEDULED" | "MISSING_DATE",
) {
  switch (state) {
    case "DRAFT":
      return "profile.statusDraft";
    case "SCHEDULED":
      return "profile.statusScheduled";
    case "MISSING_DATE":
      return "profile.statusMissingDate";
    case "PUBLISHED":
      return "profile.statusPublished";
  }
}
