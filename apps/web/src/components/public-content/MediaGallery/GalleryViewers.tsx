"use client";

import { useMemo } from "react";

import { galleryLightboxImage, GalleryLightbox } from "./GalleryLightbox";
import { PreviewGalleryLightbox } from "./PreviewGalleryLightbox";

import type { GalleryImage } from "@nextpress/shared/media";

import type { PreviewMediaLoader } from "../ContentMediaImage/ContentMediaImage.types";

// The shared public viewer after hydration, or the editor's preview viewer when a loader is available.
export function GalleryViewers({
  lightbox,
  previewLoader,
  viewable,
  openIndex,
  onIndexChange,
  onClose,
}: {
  lightbox: boolean;
  previewLoader: PreviewMediaLoader | null;
  viewable: GalleryImage[];
  openIndex: number | null;
  onIndexChange: (index: number) => void;
  onClose: () => void;
}) {
  const viewerImages = useMemo(
    () => viewable.map(galleryLightboxImage),
    [viewable],
  );

  return (
    <>
      {lightbox && (
        <GalleryLightbox
          images={viewerImages}
          index={openIndex}
          onIndexChange={onIndexChange}
          onClose={onClose}
        />
      )}
      {previewLoader && openIndex !== null && (
        <PreviewGalleryLightbox
          key={JSON.stringify(viewable)}
          images={viewable}
          index={openIndex}
          load={previewLoader}
          onIndexChange={onIndexChange}
          onClose={onClose}
        />
      )}
    </>
  );
}
