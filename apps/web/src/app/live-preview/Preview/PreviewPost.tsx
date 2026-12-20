"use client";

import { readPageDocument } from "@nextpress/shared/page-document";

import { parsePublicRichContent } from "@/lib/content/rich-content";
import { previewViews } from "@/templates/client-views";

import { PreviewDocumentBlocks, previewCover } from "./PreviewPageContent";

import type { LivePreviewSnapshot } from "@nextpress/shared/revisions";

import type { PublicContent } from "@/lib/content/public-content.server";

import type { PreviewAppearance } from "./PreviewPageContent";

/**
 * Maps an editorial snapshot onto the public content contract that the views render. The
 * snapshot carries no taxonomies or author, so those parts of the article are omitted.
 */
export function previewPublicContent(
  snapshot: LivePreviewSnapshot,
): PublicContent {
  const pageDocument = snapshot.pageDocument
    ? readPageDocument(snapshot.pageDocument)
    : null;

  return {
    slug: snapshot.slug,
    title: snapshot.title,
    summary: "",
    intro: snapshot.excerpt
      ? parsePublicRichContent(snapshot.excerpt)
      : undefined,
    publishedAt: snapshot.publishedAt ?? "",
    author: snapshot.author ?? null,
    taxonomies: snapshot.taxonomies ?? [],
    content: parsePublicRichContent(snapshot.content),
    cover: previewCover(snapshot.cover),
    pageDocument: pageDocument?.supported ? pageDocument.document : null,
  };
}

/** Post drafts use the template's article view, with the snapshot's blocks as children. */
export function PreviewPost({
  appearance,
  adminOrigin,
  snapshot,
}: {
  appearance: PreviewAppearance;
  adminOrigin: string;
  snapshot: LivePreviewSnapshot;
}) {
  const { Post } = previewViews[appearance.websiteTemplate];

  return (
    <Post content={previewPublicContent(snapshot)}>
      <PreviewDocumentBlocks
        adminOrigin={adminOrigin}
        raw={snapshot.pageDocument}
      />
    </Post>
  );
}
