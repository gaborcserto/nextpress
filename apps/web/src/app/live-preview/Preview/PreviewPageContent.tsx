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
import { previewViews } from "@/templates/client-views";

import { previewPublicContent } from "./PreviewPost";
import { getPreviewDocumentListing, getPreviewPosts } from "../actions";

import type { WebsiteTemplateId } from "@nextpress/shared";
import type { EditorImage } from "@nextpress/shared/media";
import type { LivePreviewSnapshot } from "@nextpress/shared/revisions";
import type { ReactNode } from "react";

import type { DocumentListingProps } from "@/components/PageDocument/PageDocumentView";
import type { ArchiveProps, HomeProps } from "@/templates/types";

export type PreviewAppearance = Pick<
  ArchiveProps,
  "postsPerPage" | "listingMode"
> &
  Pick<
    HomeProps,
    | "siteName"
    | "siteDescription"
    | "homepage"
    | "tagBatch"
    | "categoryBatch"
    | "settings"
  > & { websiteTemplate: WebsiteTemplateId };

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

/** Loads the requested listing page; the previous page stays visible until the next one arrives. */
function usePreviewPostsPage(page: number, tag: string | null) {
  const [result, setResult] = useState<{
    page: number;
    batch: Awaited<ReturnType<typeof getPreviewPosts>>;
    failed?: boolean;
  } | null>(null);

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

  return result;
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
  const { Archive } = previewViews[appearance.websiteTemplate];
  const tag = snapshot.listingTagSlug ?? null;
  const [page, setPage] = useState(1);
  const result = usePreviewPostsPage(page, tag);

  const navigation = useMemo(
    () => ({
      changePage: setPage,
      loadPage: (nextPage: number) => getPreviewPosts(nextPage, tag),
    }),
    [tag],
  );
  const batch = result?.batch;

  return (
    <Archive
      {...appearance}
      title={snapshot.title}
      basePath={`/pages/${encodeURIComponent(snapshot.slug)}`}
      page={result?.page ?? 1}
      posts={batch?.posts ?? []}
      hasMore={batch?.hasMore ?? false}
      total={batch?.total}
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
    </Archive>
  );
}

export function PreviewPageContent({
  adminOrigin,
  snapshot,
  appearance,
  homepage,
}: {
  adminOrigin: string;
  snapshot: LivePreviewSnapshot;
  appearance: PreviewAppearance;
  /** Home page draft resolved for this template; the published homepage is used when absent. */
  homepage?: HomeProps["homepage"];
}) {
  const type = resolvePageType(snapshot.layout);
  const views = previewViews[appearance.websiteTemplate];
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
      <views.Home {...appearance} homepage={homepage ?? appearance.homepage}>
        <HomeEditorialContent
          content={snapshot.content}
          mediaOrigin={adminOrigin}
        />
        {blocks}
      </views.Home>
    );
  }

  return (
    <views.Page content={previewPublicContent(snapshot)}>
      {blocks}
      {type === "gallery" && (
        <MediaGallery images={snapshot.gallery} previewViewer />
      )}
    </views.Page>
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
