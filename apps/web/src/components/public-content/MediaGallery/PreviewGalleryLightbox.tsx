import { useState } from "react";

import { GalleryLightbox } from "./GalleryLightbox";
import {
  usePreviewOriginal,
  usePreviewThumbnails,
  type PreviewSources,
} from "./use-preview-gallery-sources";

import type { GalleryImage } from "@nextpress/shared/media";

import type { PreviewMediaLoader } from "../ContentMediaImage/ContentMediaImage.types";

export function PreviewGalleryLightbox({
  images,
  index,
  load,
  onIndexChange,
  onClose,
}: {
  images: readonly GalleryImage[];
  index: number;
  load: PreviewMediaLoader;
  onIndexChange: (index: number) => void;
  onClose: () => void;
}) {
  const [sources, setSources] = useState<PreviewSources>({});
  const [attempt, setAttempt] = useState(0);
  // The host keys this viewer by the snapshot so byte URLs share its lifetime.
  const [galleryImages] = useState(images);
  const activeIndex = Math.min(index, Math.max(galleryImages.length - 1, 0));
  const active = galleryImages[activeIndex];

  usePreviewThumbnails({ images: galleryImages, load, setSources });
  usePreviewOriginal({ active, load, attempt, setSources });

  return (
    <GalleryLightbox
      images={galleryImages.map((image) => ({
        id: image.id,
        alt: image.alt ?? "",
        caption: image.caption,
        width: image.width,
        height: image.height,
        src:
          sources[image.id]?.original ?? sources[image.id]?.thumbnail ?? null,
        previewSrc: sources[image.id]?.thumbnail,
        unavailable: sources[image.id]?.failed,
      }))}
      index={activeIndex}
      onIndexChange={onIndexChange}
      onRetry={() => {
        if (!active) {
          return;
        }

        setSources((current) => ({
          ...current,
          [active.id]: { ...current[active.id], failed: false },
        }));
        setAttempt((value) => value + 1);
      }}
      onClose={onClose}
    />
  );
}
