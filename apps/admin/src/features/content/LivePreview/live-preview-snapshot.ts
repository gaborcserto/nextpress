import { slateToString, type SlateLike } from "../editor/editor";

import type { ContentLayout } from "@nextpress/shared/content";
import type { EditorImage } from "@nextpress/shared/media";
import type { PageDocument } from "@nextpress/shared/page-document";
import type { LivePreviewSnapshot } from "@nextpress/shared/revisions";

export type PreviewSnapshot = LivePreviewSnapshot;

/** The editor's unsaved values as the preview renders them; fields the editor does not own come from the saved snapshot. */
export type PreviewValues = {
  type?: ContentLayout;
  publishedAt?: string | null;
  title: string;
  slug: string;
  content?: SlateLike;
  excerpt?: SlateLike;
  listingTag?: { slug: string } | null;
  tags?: { slug: string; name: string }[];
  cover?: EditorImage | null;
  gallery?: EditorImage[];
  pageDocument?: PageDocument | null;
};

/** Gallery entries are kept only when they still point at their media; a GIF keeps its animated flag. */
function previewGallery(gallery: EditorImage[] | undefined) {
  return gallery?.flatMap(
    ({ id, url, mime, alt, width, height, caption, variants }) =>
      url === `/media/${id}`
        ? [
            {
              id,
              url,
              alt,
              width,
              height,
              caption,
              variants,
              ...(mime === "image/gif" ? { gif: true as const } : {}),
            },
          ]
        : [],
  );
}

export function previewSnapshotFrom(
  values: PreviewValues,
  saved: PreviewSnapshot | null,
): PreviewSnapshot {
  return {
    title: values.title,
    publishedAt: values.publishedAt,
    slug: values.slug,
    content: slateToString(values.content),
    excerpt: slateToString(values.excerpt),
    layout: values.type ?? saved?.layout ?? "STANDARD",
    pageDocument: values.pageDocument
      ? JSON.stringify(values.pageDocument)
      : (saved?.pageDocument ?? null),
    cover: values.cover === undefined ? saved?.cover : values.cover,
    gallery: previewGallery(values.gallery),
    listingTagSlug: values.listingTag?.slug ?? null,
    // Tags come from the editor so unsaved selections appear at once; the author
    // does not change while editing and is taken from the saved revision.
    taxonomies: values.tags
      ? values.tags.map(({ slug, name }) => ({
          type: "TAG" as const,
          slug,
          name,
        }))
      : saved?.taxonomies,
    author: saved?.author ?? null,
  };
}
