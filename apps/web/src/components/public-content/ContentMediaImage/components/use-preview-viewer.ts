"use client";

import { useEffect, useRef, useState } from "react";

import { isGifBytes } from "./preview-media";

import type { PreviewMediaLoader } from "../ContentMediaImage.types";

// The full-size lightbox image, loaded on demand. Animated GIFs and failed loads show an error instead.
export function usePreviewViewer(id: string, load: PreviewMediaLoader) {
  const [viewerUrl, setViewerUrl] = useState<string | null>(null);
  const [viewerLoading, setViewerLoading] = useState(false);
  const [viewerError, setViewerError] = useState(false);
  const viewerRequest = useRef<AbortController | null>(null);

  useEffect(() => () => viewerRequest.current?.abort(), [id, load]);

  useEffect(() => {
    return () => {
      if (viewerUrl) {
        URL.revokeObjectURL(viewerUrl);
      }
    };
  }, [viewerUrl]);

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

    if (!bytes || isGifBytes(bytes)) {
      setViewerError(true);

      return;
    }

    setViewerUrl(URL.createObjectURL(new Blob([bytes])));
  }

  function closeViewer() {
    setViewerUrl(null);
  }

  return {
    viewerUrl,
    viewerLoading,
    viewerError,
    openViewer,
    closeViewer,
  };
}
