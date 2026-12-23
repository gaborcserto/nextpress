"use client";

import { useEffect, useRef, useState } from "react";

import { drawPreview } from "./preview-media";

import type { ImageVariantId } from "@nextpress/shared/media";

import type { PreviewMediaLoader } from "../ContentMediaImage.types";

// Draws the first frame once the canvas nears the viewport; an animated GIF switches to playback.
export function usePreviewCanvas({
  id,
  load,
  gif,
  variant,
}: {
  id: string;
  load: PreviewMediaLoader;
  gif: boolean;
  variant: ImageVariantId | undefined;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [playback, setPlayback] = useState<{
    url: string;
    loader: PreviewMediaLoader;
  } | null>(null);

  useEffect(() => {
    const canvas = ref.current;

    if (!canvas) {
      return;
    }

    const abort = new AbortController();
    let objectUrl: string | undefined;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          observer.disconnect();
          void drawPreview(canvas, {
            id,
            load,
            gif,
            variant,
            signal: abort.signal,
            onAnimated(url) {
              objectUrl = url;
              setPlayback({ url, loader: load });
            },
          });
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

  return { ref, playback };
}
