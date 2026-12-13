"use client";

import { resolvePageType } from "@nextpress/shared/content";
import { readPageDocument } from "@nextpress/shared/page-document";
import { useEffect, useMemo, useState } from "react";

import {
  DocumentListingItems,
  PageDocumentView,
} from "@/components/PageDocument/PageDocumentView";
import { HomeEditorialContent } from "@/components/public-content/HomeEditorialContent";
import { MediaGallery } from "@/components/public-content/MediaGallery";
import { PostCover } from "@/components/public-content/PostCover";
import { RichContent } from "@/components/RichContent";
import { LocalizedDate, UiText } from "@/lib/i18n/client";
import { BlogArchive } from "@/templates/blog/BlogArchive";
import { BlogHome } from "@/templates/blog/BlogHome";
import { BlogPage } from "@/templates/blog/BlogPage";

import { getPreviewDocumentListing, getPreviewPosts } from "../actions";

import type { EditorImage } from "@nextpress/shared/media";
import type { LivePreviewSnapshot } from "@nextpress/shared/revisions";
import type { ReactNode } from "react";

import type { DocumentListingProps } from "@/components/PageDocument/PageDocumentView";
import type { ArchiveProps, HomeProps } from "@/templates/types";

export type PreviewAppearance = Pick<
  ArchiveProps,
  "postsPerPage" | "listingMode" | "listVariant"
> &
  Pick<HomeProps, "siteName" | "siteDescription" | "posts" | "tagBatch">;

function PreviewDocumentListing({
  kind,
  limit,
  taxonomyId,
}: DocumentListingProps) {
  const [items, setItems] = useState<Awaited<
    ReturnType<typeof getPreviewDocumentListing>
  > | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;

    void getPreviewDocumentListing({ kind, limit, taxonomyId })
      .then((result) => {
        if (active) {
          setItems(result);
        }
      })
      .catch(() => {
        if (active) {
          setFailed(true);
        }
      });

    return () => {
      active = false;
    };
  }, [kind, limit, taxonomyId]);

  if (failed) {
    return (
      <p role="alert">
        <UiText id="posts.loadError" />
      </p>
    );
  }

  return items ? (
    <DocumentListingItems items={items} />
  ) : (
    <p role="status">
      <UiText id="posts.loading" />
    </p>
  );
}

function PreviewPostsPage({
  snapshot,
  appearance,
  children,
}: {
  snapshot: LivePreviewSnapshot;
  appearance: PreviewAppearance;
  children: ReactNode;
}) {
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<{
    page: number;
    batch: Awaited<ReturnType<typeof getPreviewPosts>>;
    failed?: boolean;
  } | null>(null);
  const tag = snapshot.listingTagSlug ?? null;

  useEffect(() => {
    let active = true;

    void getPreviewPosts(page, tag)
      .then((batch) => {
        if (active) {
          setResult({ page, batch });
        }
      })
      .catch(() => {
        if (active) {
          setResult({ page, batch: null, failed: true });
        }
      });

    return () => {
      active = false;
    };
  }, [page, tag]);

  const navigation = useMemo(
    () => ({
      changePage: setPage,
      loadPage: (nextPage: number) => getPreviewPosts(nextPage, tag),
    }),
    [tag],
  );
  const batch = result?.batch;

  return (
    <BlogArchive
      {...appearance}
      title={snapshot.title}
      basePath={`/pages/${encodeURIComponent(snapshot.slug)}`}
      page={result?.page ?? 1}
      posts={batch?.posts ?? []}
      hasMore={batch?.hasMore ?? false}
      previewNavigation={navigation}
    >
      <PostCover title={snapshot.title} cover={previewCover(snapshot.cover)} />
      {snapshot.publishedAt && <LocalizedDate value={snapshot.publishedAt} />}
      <RichContent content={snapshot.content} />
      {children}
      {result?.page !== page && (
        <p role="status">
          <UiText id="posts.loading" />
        </p>
      )}
      {result?.failed && (
        <p role="alert">
          <UiText id="posts.loadError" />
        </p>
      )}
    </BlogArchive>
  );
}

export function PreviewPageContent({
  adminOrigin,
  snapshot,
  appearance,
}: {
  adminOrigin: string;
  snapshot: LivePreviewSnapshot;
  appearance: PreviewAppearance;
}) {
  const type = resolvePageType(snapshot.layout);
  const blocks = (
    <PreviewDocumentBlocks
      raw={snapshot.pageDocument}
      adminOrigin={adminOrigin}
    />
  );

  if (type === "posts") {
    return (
      <PreviewPostsPage
        key={JSON.stringify([snapshot.slug, snapshot.listingTagSlug])}
        snapshot={snapshot}
        appearance={appearance}
      >
        {blocks}
      </PreviewPostsPage>
    );
  }

  if (type === "home") {
    return (
      <BlogHome {...appearance}>
        <HomeEditorialContent
          content={snapshot.content}
          mediaOrigin={adminOrigin}
        />
        {blocks}
      </BlogHome>
    );
  }

  return (
    <BlogPage content={{ ...snapshot, cover: previewCover(snapshot.cover) }}>
      {blocks}
      {type === "gallery" && (
        <MediaGallery images={snapshot.gallery} previewViewer />
      )}
    </BlogPage>
  );
}

export function previewCover(cover?: EditorImage | null) {
  return cover
    ? {
        url: `/media/${cover.id}`,
        alt: cover.alt ?? "",
        ...(cover.alt === "" ? { decorative: true as const } : {}),
        width: cover.width ?? 1200,
        height: cover.height ?? 800,
        variants: cover.variants,
        ...(cover.mime === "image/gif" ? { gif: true as const } : {}),
      }
    : null;
}

export function PreviewDocumentBlocks({
  raw,
  adminOrigin,
}: {
  raw: string | null;
  adminOrigin: string;
}) {
  const document = useMemo(() => (raw ? readPageDocument(raw) : null), [raw]);

  return document?.supported && document.document.blocks.length > 0 ? (
    <PageDocumentView
      key={raw}
      document={document.document}
      Listing={PreviewDocumentListing}
      documentOrigin={adminOrigin}
    />
  ) : null;
}
