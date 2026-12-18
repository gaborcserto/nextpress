"use client";

import {
  imageViewerSources,
  MediaIdSchema,
  selectImageVariant,
} from "@nextpress/shared/media";
import { createContext, useContext, useState, type ReactNode } from "react";

import {
  galleryLightboxImage,
  GalleryLightbox,
} from "../MediaGallery/GalleryLightbox";
import { GifPlayback } from "./components/GifPlayback";
import { PreviewImage } from "./components/PreviewImage";

import type { ImageVariant } from "@nextpress/shared/media";

import type { MediaProps, PreviewMediaLoader } from "./ContentMediaImage.types";

export const PreviewMediaContext = createContext<PreviewMediaLoader | null>(
  null,
);

const ContentMediaContext = createContext<
  readonly {
    id: string;
    width: number | null;
    height: number | null;
    variants: readonly ImageVariant[];
  }[]
>([]);

export function ContentMediaProvider({
  media,
  children,
}: {
  media?: readonly {
    id: string;
    width: number | null;
    height: number | null;
    variants: readonly ImageVariant[];
  }[];
  children: ReactNode;
}) {
  return (
    <ContentMediaContext.Provider value={media ?? []}>
      {children}
    </ContentMediaContext.Provider>
  );
}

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
  const [failedVariant, setFailedVariant] = useState<string | null>(null);
  const [unavailableSource, setUnavailableSource] = useState<string | null>(
    null,
  );
  const [viewerOpen, setViewerOpen] = useState(false);
  const id = src.startsWith("/media/")
    ? MediaIdSchema.safeParse(src.slice(7))
    : null;
  const metadata = id?.success
    ? contentMedia.find((item) => item.id === id.data)
    : undefined;
  const availableVariants = variants ?? metadata?.variants;
  const validDimensions =
    metadata &&
    metadata.width !== null &&
    metadata.height !== null &&
    metadata.width > 0 &&
    metadata.height > 0;
  const displayWidth = validDimensions ? (metadata.width ?? width) : width;
  const displayHeight = validDimensions ? (metadata.height ?? height) : height;

  if (load) {
    return id?.success ? (
      <PreviewImage
        key={id.data}
        id={id.data}
        width={width}
        height={height}
        alt={alt}
        gif={gif}
        load={load}
        viewer={viewer && !gif}
        variant={
          selectImageVariant(availableVariants, variantEdge)?.id ??
          selectImageVariant(availableVariants, 320)?.id
        }
      />
    ) : null;
  }

  if (gif) {
    return <GifPlayback src={src} alt={alt} width={width} height={height} />;
  }

  if (unavailableSource === src) {
    return (
      <span
        role={alt ? "img" : undefined}
        aria-label={alt || undefined}
        aria-hidden={!alt || undefined}
        style={{
          display: "block",
          width: "100%",
          aspectRatio: `${displayWidth} / ${displayHeight}`,
          backgroundColor: "var(--color-surface-muted)",
        }}
      />
    );
  }

  const variant = id?.success
    ? selectImageVariant(availableVariants, variantEdge)
    : undefined;
  const variantUrl = variant ? `${src}/variants/${variant.id}` : null;
  const source = failedVariant === src ? src : (variantUrl ?? src);
  const srcSet =
    id?.success && availableVariants?.length && failedVariant !== src
      ? imageViewerSources(
          { width: displayWidth, variants: availableVariants },
          src,
        ).srcSet
      : undefined;

  const image = (
    // The existing derivative descriptors provide width candidates; Next Image's
    // unoptimized mode does not emit a responsive srcset for them.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={(element) => {
        // A derivative can fail before hydration attaches the error handler.
        if (
          element?.complete &&
          element.currentSrc &&
          element.naturalWidth === 0
        ) {
          if (srcSet || source !== src) {
            setFailedVariant(src);
          } else {
            setUnavailableSource(src);
          }
        }
      }}
      src={source}
      srcSet={srcSet}
      width={displayWidth}
      height={displayHeight}
      alt={alt}
      {...props}
      onError={() => {
        if (srcSet || source !== src) {
          setFailedVariant(src);
        } else {
          setUnavailableSource(src);
        }
      }}
    />
  );

  if (!viewer || !alt || !id?.success) {
    return image;
  }

  const viewerImage = galleryLightboxImage({
    id: id.data,
    url: src,
    alt,
    width: displayWidth,
    height: displayHeight,
    variants: availableVariants ? [...availableVariants] : undefined,
  });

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
