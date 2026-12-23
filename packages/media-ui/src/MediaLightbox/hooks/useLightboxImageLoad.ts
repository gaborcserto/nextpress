import { useCallback, useState } from "react";

import type { MediaLightboxImage } from "../MediaLightbox.types";

type Settled = { source: string; status: "loaded" | "error" };

/**
 * Tracks the load state of one image. Each retry changes the source key, so a
 * load or error event from a superseded source or attempt is ignored.
 */
export function useLightboxImageLoad(
  image: MediaLightboxImage,
  onRetry: () => void,
) {
  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState<Settled | null>(null);
  const source = `${image.src}\n${image.srcSet ?? ""}\n${attempt}`;
  const status = image.unavailable
    ? "error"
    : settled?.source === source
      ? settled.status
      : "loading";

  // A cached image can be complete before its load event reaches React.
  const detectCompletedImage = useCallback(
    (element: HTMLImageElement | null) => {
      if (element?.complete && element.naturalWidth > 0) {
        setSettled({ source, status: "loaded" });
      }
    },
    [source],
  );

  function settle(status: Settled["status"]) {
    setSettled({ source, status });
  }

  function retry() {
    onRetry();
    setAttempt(attempt + 1);
  }

  return { source, status, detectCompletedImage, settle, retry };
}
