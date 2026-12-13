import { useEffect, useRef, useState } from "react";

import { useTranslations } from "@/lib/i18n/client";

import { GifPlayback } from "./GifPlayback";
import styles from "./PreviewImage.module.css";
import { GalleryLightbox } from "../../MediaGallery/GalleryLightbox";

import type { ImageVariantId } from "@nextpress/shared/media";

import type { PreviewMediaLoader } from "../ContentMediaImage.types";

const MAX_PREVIEW_EDGE = 1024;

export function PreviewImage({
  id,
  width,
  height,
  alt,
  gif = false,
  load,
  viewer = false,
  variant,
}: {
  id: string;
  width: number;
  height: number;
  alt: string;
  gif?: boolean;
  load: PreviewMediaLoader;
  viewer?: boolean;
  variant?: ImageVariantId;
}) {
  const text = useTranslations("lightbox");
  const ref = useRef<HTMLCanvasElement>(null);
  const [viewerUrl, setViewerUrl] = useState<string | null>(null);
  const [viewerLoading, setViewerLoading] = useState(false);
  const [viewerError, setViewerError] = useState(false);
  const viewerRequest = useRef<AbortController | null>(null);
  const [playback, setPlayback] = useState<{
    url: string;
    loader: typeof load;
  } | null>(null);

  useEffect(() => () => viewerRequest.current?.abort(), [id, load]);

  useEffect(() => {
    return () => {
      if (viewerUrl) {
        URL.revokeObjectURL(viewerUrl);
      }
    };
  }, [viewerUrl]);

  useEffect(() => {
    const canvas = ref.current;

    if (!canvas) {
      return;
    }

    const abort = new AbortController();
    let objectUrl: string | undefined;

    async function draw(element: HTMLCanvasElement) {
      try {
        // GIF thumbnails are static first frames; playback needs the original.
        const selected =
          variant && !gif ? await load(id, abort.signal, false, variant) : null;
        const bytes = selected ?? (await load(id, abort.signal, gif));

        if (!bytes || abort.signal.aborted) {
          return;
        }

        const signature = new TextDecoder().decode(bytes.slice(0, 6));

        if (signature === "GIF87a" || signature === "GIF89a") {
          objectUrl = URL.createObjectURL(
            new Blob([bytes], { type: "image/gif" }),
          );
          setPlayback({ url: objectUrl, loader: load });

          return;
        }

        const image = await createImageBitmap(new Blob([bytes]));

        try {
          if (!abort.signal.aborted) {
            const scale = Math.min(
              element.width / image.width,
              element.height / image.height,
            );
            const drawnWidth = image.width * scale;
            const drawnHeight = image.height * scale;

            element
              .getContext("2d")
              ?.drawImage(
                image,
                (element.width - drawnWidth) / 2,
                (element.height - drawnHeight) / 2,
                drawnWidth,
                drawnHeight,
              );
          }
        } finally {
          image.close();
        }
      } catch {
        // Failed media keeps its accessible name and reserved space.
      }
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          observer.disconnect();
          void draw(canvas);
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(canvas);

    return () => {
      observer.disconnect();
      abort.abort();

      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [gif, id, load, variant]);

  if (playback?.loader === load) {
    return (
      <GifPlayback src={playback.url} alt={alt} width={width} height={height} />
    );
  }

  const scale = Math.min(1, MAX_PREVIEW_EDGE / Math.max(width, height));

  const canvas = (
    <canvas
      ref={ref}
      role={alt ? "img" : undefined}
      aria-label={alt || undefined}
      aria-hidden={!alt || undefined}
      style={{ width: "100%", height: "auto", display: "block" }}
      width={Math.max(1, Math.round(width * scale))}
      height={Math.max(1, Math.round(height * scale))}
    />
  );

  async function openViewer() {
    if (viewerLoading) {
      return;
    }

    const abort = new AbortController();
    viewerRequest.current = abort;
    setViewerError(false);
    setViewerLoading(true);
    let bytes: ArrayBuffer | null;

    try {
      bytes = await load(id, abort.signal, true);
    } catch {
      bytes = null;
    }

    if (abort.signal.aborted) {
      return;
    }

    setViewerLoading(false);

    const signature = bytes && new TextDecoder().decode(bytes.slice(0, 6));

    if (!bytes || signature === "GIF87a" || signature === "GIF89a") {
      setViewerError(true);

      return;
    }

    setViewerUrl(URL.createObjectURL(new Blob([bytes])));
  }

  function closeViewer() {
    setViewerUrl(null);
  }

  if (!viewer || !alt) {
    return canvas;
  }

  return (
    <>
      <button
        type="button"
        className={styles.open}
        onClick={(event) => {
          event.currentTarget.focus();
          void openViewer();
        }}
        aria-busy={viewerLoading}
        aria-label={`${text("open", { current: 1 })}: ${alt}`}
      >
        {canvas}
      </button>
      {viewerError && <p role="alert">{text("error")}</p>}
      <GalleryLightbox
        images={viewerUrl ? [{ id, src: viewerUrl, alt, width, height }] : []}
        index={viewerUrl ? 0 : null}
        onIndexChange={() => {}}
        onClose={closeViewer}
      />
    </>
  );
}
