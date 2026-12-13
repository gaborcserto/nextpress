import { useCallback, useState } from "react";

import styles from "../MediaLightbox.module.css";

import type { CSSProperties } from "react";

import type {
  MediaLightboxImage,
  MediaLightboxLabels,
} from "../MediaLightbox.types";

type Settled = { source: string; status: "loaded" | "error" };

/**
 * Displays one image with its preview, loading and error states. Owners key
 * this component by image identity, so state never carries over to another
 * image; the source key additionally ignores events from a superseded source
 * or attempt.
 */
export function LightboxImage({
  image,
  labels,
  onRetry,
}: {
  image: MediaLightboxImage;
  labels: Pick<MediaLightboxLabels, "loading" | "error" | "retry">;
  /** Called before the retry control disappears, so focus has a target. */
  onRetry: () => void;
}) {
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

  function retry() {
    onRetry();
    setAttempt(attempt + 1);
  }

  return (
    <div
      className={styles.frame}
      style={intrinsicSize(image)}
      data-status={status}
    >
      {image.previewSrc && status !== "loaded" && (
        <img
          className={styles.preview}
          src={image.previewSrc}
          alt=""
          draggable={false}
        />
      )}
      {status !== "error" && image.src && (
        <img
          key={source}
          ref={detectCompletedImage}
          className={styles.image}
          src={image.src}
          srcSet={image.srcSet}
          sizes={image.srcSet ? displaySizes(image) : undefined}
          alt={image.alt}
          draggable={false}
          onLoad={() => setSettled({ source, status: "loaded" })}
          onError={() => setSettled({ source, status: "error" })}
        />
      )}
      {status === "loading" && (
        <p className={styles.status}>{labels.loading}</p>
      )}
      {status === "error" && (
        <div role="alert" className={styles.status}>
          <p>{labels.error}</p>
          <button type="button" className={styles.textControl} onClick={retry}>
            {labels.retry}
          </button>
        </div>
      )}
    </div>
  );
}

function hasIntrinsicSize(
  image: MediaLightboxImage,
): image is MediaLightboxImage & { width: number; height: number } {
  return Boolean(
    image.width && image.height && image.width > 0 && image.height > 0,
  );
}

/* The box never exceeds the intrinsic size, so small images are not enlarged. */
function intrinsicSize(image: MediaLightboxImage) {
  if (!hasIntrinsicSize(image)) {
    return undefined;
  }

  return {
    "--media-lightbox-width": `${image.width}px`,
    "--media-lightbox-height": `${image.height}px`,
  } as CSSProperties;
}

/* Portrait images fill the viewport height first and need fewer pixels. */
function displaySizes(image: MediaLightboxImage) {
  if (!hasIntrinsicSize(image)) {
    return "100vw";
  }

  return `min(100vw, ${Math.ceil((image.width / image.height) * 100)}vh)`;
}
