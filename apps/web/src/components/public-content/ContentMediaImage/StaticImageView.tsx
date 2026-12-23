"use client";

import { ViewableImage } from "./ViewableImage";
import { galleryLightboxImage } from "../MediaGallery/GalleryLightbox";

import type { ImageVariant } from "@nextpress/shared/media";
import type { ReactNode } from "react";

// The image itself, wrapped in the lightbox when it is viewable: it needs an alternative text and a known media id.
export function StaticImageView({
  src,
  image,
  alt,
  mediaId,
  viewer,
  displayWidth,
  displayHeight,
  variants,
}: {
  src: string;
  image: ReactNode;
  alt: string | undefined;
  mediaId: string | undefined;
  viewer: boolean;
  displayWidth: number;
  displayHeight: number;
  variants: readonly ImageVariant[] | undefined;
}) {
  if (!viewer || !alt || !mediaId) {
    return image;
  }

  return (
    <ViewableImage
      src={src}
      image={image}
      viewerImage={galleryLightboxImage({
        id: mediaId,
        url: src,
        alt,
        width: displayWidth,
        height: displayHeight,
        variants: variants ? [...variants] : undefined,
      })}
    />
  );
}
