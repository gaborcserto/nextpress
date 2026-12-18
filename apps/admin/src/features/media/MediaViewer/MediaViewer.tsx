"use client";

import { MediaLightbox } from "@nextpress/media-ui/media-lightbox";
import { imageViewerSources, type EditorImage } from "@nextpress/shared/media";

import { useFormatter, useTranslations } from "@/lib/i18n/use-translations";
import { safeImageUrl } from "@/lib/security/image-url";

import styles from "./MediaViewer.module.css";

import type {
  MediaLightboxImage,
  MediaLightboxLabels,
} from "@nextpress/media-ui/media-lightbox";

type ViewableAsset = Pick<
  EditorImage,
  | "id"
  | "url"
  | "mime"
  | "alt"
  | "width"
  | "height"
  | "filename"
  | "caption"
  | "variants"
>;

/**
 * Library images load through the authenticated same-origin `/api/media`
 * forwarding, so drafts and unpublished media stay behind API authorization.
 * GIFs are excluded: the Admin plays them only on request.
 */
export function adminViewerImage(
  asset: ViewableAsset,
): MediaLightboxImage | null {
  const managed = asset.url === `/media/${asset.id}`;
  const canonical = managed
    ? `/api/media/${asset.id}`
    : safeImageUrl(asset.url);

  if (!canonical || asset.mime === "image/gif") {
    return null;
  }

  return {
    id: asset.id,
    ...imageViewerSources(
      { width: asset.width, variants: managed ? asset.variants : undefined },
      canonical,
    ),
    alt: asset.alt ?? "",
    width: asset.width,
    height: asset.height,
    title: asset.filename,
    dimensions:
      asset.width && asset.height
        ? `${asset.width} × ${asset.height} px`
        : null,
    caption: asset.caption,
  };
}

export function MediaViewer({
  images,
  index,
  onIndexChange,
  onClose,
}: {
  images: readonly MediaLightboxImage[];
  /** The active image, or `null` while the viewer is closed. */
  index: number | null;
  onIndexChange: (index: number) => void;
  onClose: () => void;
}) {
  const text = useTranslations("media");
  const format = useFormatter();
  const labels: MediaLightboxLabels = {
    close: text("viewer.close"),
    previous: text("viewer.previous"),
    next: text("viewer.next"),
    loading: text("viewer.loading"),
    error: text("viewer.error"),
    retry: text("viewer.retry"),
    thumbnails: text("viewer.thumbnails"),
    counter: (current, total) =>
      text("viewer.counter", {
        current: format.number(current),
        total: format.number(total),
      }),
  };

  return (
    <MediaLightbox
      open={index !== null}
      onClose={onClose}
      label={text("viewer.label")}
      labels={labels}
      images={images}
      index={index ?? 0}
      onIndexChange={onIndexChange}
      thumbnails
      className={styles.adminLightbox}
      closeButtonClassName={`${styles.adminClose} admin-button admin-icon-button admin-button-ghost admin-plain-icon-button`}
    />
  );
}
