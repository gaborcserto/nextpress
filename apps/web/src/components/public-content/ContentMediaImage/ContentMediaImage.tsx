"use client";

import { createContext, useContext } from "react";

import { ContentMediaContext } from "./content-media-context";
import { displayDimensions, mediaIdFromSource } from "./media-display";
import { PreviewContentImage } from "./PreviewContentImage";
import { StaticContentImage } from "./StaticContentImage";

import type { PreviewMediaLoader, MediaProps } from "./ContentMediaImage.types";

export { ContentMediaProvider } from "./content-media-context";

export const PreviewMediaContext = createContext<PreviewMediaLoader | null>(
  null,
);

// An image in page content. With a preview loader (the editor's live preview) it loads the media
// through that loader; otherwise it renders the public derivative with its fallbacks.
export function ContentMediaImage({
  src,
  width,
  height,
  alt,
  gif,
  variants,
  variantEdge = 1280,
  viewer = false,
  ...props
}: MediaProps) {
  const load = useContext(PreviewMediaContext);
  const contentMedia = useContext(ContentMediaContext);
  const mediaId = mediaIdFromSource(src);
  const metadata = mediaId
    ? contentMedia.find((item) => item.id === mediaId)
    : undefined;
  const availableVariants = variants ?? metadata?.variants;
  const { width: displayWidth, height: displayHeight } = displayDimensions(
    metadata,
    width,
    height,
  );

  if (load) {
    return mediaId ? (
      <PreviewContentImage
        mediaId={mediaId}
        load={load}
        width={width}
        height={height}
        alt={alt}
        gif={gif}
        variants={availableVariants}
        variantEdge={variantEdge}
        viewer={viewer}
      />
    ) : null;
  }

  return (
    <StaticContentImage
      src={src}
      width={width}
      height={height}
      alt={alt}
      gif={gif}
      variants={availableVariants}
      variantEdge={variantEdge}
      viewer={viewer}
      mediaId={mediaId}
      displayWidth={displayWidth}
      displayHeight={displayHeight}
      {...props}
    />
  );
}
