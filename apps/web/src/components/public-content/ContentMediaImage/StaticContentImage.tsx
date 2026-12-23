"use client";

import { GifPlayback } from "./components/GifPlayback";
import { RecoveringImage } from "./RecoveringImage";
import { StaticImageView } from "./StaticImageView";
import { UnavailableMedia } from "./UnavailableMedia";
import { useStaticImageFallback } from "./use-static-image-fallback";
import { variantSources } from "./variant-sources";

import type { ImageVariant } from "@nextpress/shared/media";

import type { MediaProps } from "./ContentMediaImage.types";

type StaticOptions = Omit<MediaProps, "variants" | "viewer"> & {
  mediaId: string | undefined;
  variants: readonly ImageVariant[] | undefined;
  viewer: boolean;
  displayWidth: number;
  displayHeight: number;
};

// Renders an image without a preview loader: the derivative first, the original on failure, and a
// placeholder frame when even the original is unavailable.
export function StaticContentImage({
  src,
  alt,
  gif,
  width,
  height,
  variants,
  variantEdge = 1280,
  viewer,
  mediaId,
  displayWidth,
  displayHeight,
  ...props
}: StaticOptions) {
  const fallback = useStaticImageFallback(src);

  if (gif) {
    return <GifPlayback src={src} alt={alt} width={width} height={height} />;
  }

  if (fallback.unavailable) {
    return (
      <UnavailableMedia alt={alt} width={displayWidth} height={displayHeight} />
    );
  }

  const { source, srcSet } = variantSources({
    src,
    hasMediaId: Boolean(mediaId),
    variants,
    variantEdge,
    failedVariant: fallback.failedVariant,
    displayWidth,
  });
  const image = (
    <RecoveringImage
      src={source}
      srcSet={srcSet}
      width={displayWidth}
      height={displayHeight}
      alt={alt}
      onFailed={() => fallback.markFailed(Boolean(srcSet) || source !== src)}
      {...props}
    />
  );

  return (
    <StaticImageView
      src={src}
      image={image}
      alt={alt}
      mediaId={mediaId}
      viewer={viewer}
      displayWidth={displayWidth}
      displayHeight={displayHeight}
      variants={variants}
    />
  );
}
