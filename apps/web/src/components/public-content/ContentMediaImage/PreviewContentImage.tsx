"use client";

import { selectImageVariant } from "@nextpress/shared/media";

import { PreviewImage } from "./components/PreviewImage";

import type { ImageVariant } from "@nextpress/shared/media";

import type { MediaProps, PreviewMediaLoader } from "./ContentMediaImage.types";

// The live-preview variant of an image: the editor's loader fetches the bytes for the chosen derivative.
export function PreviewContentImage({
  mediaId,
  load,
  width,
  height,
  alt,
  gif,
  variants,
  variantEdge,
  viewer,
}: {
  mediaId: string;
  load: PreviewMediaLoader;
  width: MediaProps["width"];
  height: MediaProps["height"];
  alt: MediaProps["alt"];
  gif: MediaProps["gif"];
  variants: readonly ImageVariant[] | undefined;
  variantEdge: number;
  viewer: boolean;
}) {
  return (
    <PreviewImage
      key={mediaId}
      id={mediaId}
      width={width}
      height={height}
      alt={alt}
      gif={gif}
      load={load}
      viewer={viewer && !gif}
      variant={
        selectImageVariant(variants, variantEdge)?.id ??
        selectImageVariant(variants, 320)?.id
      }
    />
  );
}
