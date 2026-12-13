import { MediaLightbox } from "@nextpress/media-ui/media-lightbox";
import { imageViewerSources, type GalleryImage } from "@nextpress/shared/media";

import { useFormatter, useTranslations } from "@/lib/i18n/client";

import type {
  MediaLightboxImage,
  MediaLightboxLabels,
} from "@nextpress/media-ui/media-lightbox";

/*
 * Public images stay on the anonymous `/media` proxy, which rechecks
 * publication on every request; `GalleryImageSchema` restricts the canonical
 * URL to that path.
 */
export function galleryLightboxImage(image: GalleryImage): MediaLightboxImage {
  return {
    id: image.id,
    ...imageViewerSources(image, image.url),
    alt: image.alt ?? "",
    width: image.width,
    height: image.height,
    caption: image.caption,
  };
}

export function GalleryLightbox({
  images,
  index,
  onIndexChange,
  onClose,
  onRetry,
}: {
  images: readonly MediaLightboxImage[];
  index: number | null;
  onIndexChange: (index: number) => void;
  onClose: () => void;
  onRetry?: (index: number) => void;
}) {
  const text = useTranslations("lightbox");
  const format = useFormatter();
  const labels: MediaLightboxLabels = {
    close: text("close"),
    previous: text("previous"),
    next: text("next"),
    loading: text("loading"),
    error: text("error"),
    retry: text("retry"),
    thumbnails: text("thumbnails"),
    counter: (current, total) =>
      text("counter", {
        current: format.number(current),
        total: format.number(total),
      }),
  };

  return (
    <MediaLightbox
      open={index !== null}
      onClose={onClose}
      label={text("label")}
      labels={labels}
      images={images}
      index={index ?? 0}
      onIndexChange={onIndexChange}
      onRetry={onRetry}
      thumbnails
    />
  );
}
