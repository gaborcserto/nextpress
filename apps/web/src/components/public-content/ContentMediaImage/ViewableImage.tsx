"use client";

import { useState, type ReactNode } from "react";

import { GalleryLightbox } from "../MediaGallery/GalleryLightbox";

import type { galleryLightboxImage } from "../MediaGallery/GalleryLightbox";

// An image that opens in the gallery lightbox on a plain click; modified clicks keep the link's behavior.
export function ViewableImage({
  src,
  image,
  viewerImage,
}: {
  src: string;
  image: ReactNode;
  viewerImage: ReturnType<typeof galleryLightboxImage>;
}) {
  const [viewerOpen, setViewerOpen] = useState(false);

  return (
    <>
      <a
        href={src}
        onClick={(event) => {
          if (
            event.button === 0 &&
            !event.altKey &&
            !event.ctrlKey &&
            !event.metaKey &&
            !event.shiftKey
          ) {
            event.preventDefault();
            event.currentTarget.focus();
            setViewerOpen(true);
          }
        }}
      >
        {image}
      </a>
      <GalleryLightbox
        images={[viewerImage]}
        index={viewerOpen ? 0 : null}
        onIndexChange={() => {}}
        onClose={() => setViewerOpen(false)}
      />
    </>
  );
}
