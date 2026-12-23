import { LightboxImage } from "./LightboxImage";
import { LightboxStepButtons } from "./LightboxStepButtons";
import styles from "../MediaLightbox.module.css";

import type { CSSProperties } from "react";

import type { useSwipeNavigation } from "../hooks/useSwipeNavigation";
import type {
  MediaLightboxImage,
  MediaLightboxLabels,
} from "../MediaLightbox.types";

// The image area: the current image, swipe input and previous/next controls for a multi-image set.
export function LightboxStage({
  image,
  total,
  labels,
  swipe,
  onNavigate,
  onRetry,
}: {
  image: MediaLightboxImage | undefined;
  total: number;
  labels: MediaLightboxLabels;
  swipe: ReturnType<typeof useSwipeNavigation>;
  onNavigate: (direction: 1 | -1) => void;
  onRetry: () => void;
}) {
  const stageStyle = imageStageStyle(image);

  return (
    <div
      className={
        stageStyle ? `${styles.stage} ${styles.sizedStage}` : styles.stage
      }
      style={stageStyle}
      {...swipe}
    >
      {image && (
        <LightboxImage
          key={image.id}
          image={image}
          labels={labels}
          onRetry={onRetry}
        />
      )}
      {total > 1 && (
        <LightboxStepButtons labels={labels} onNavigate={onNavigate} />
      )}
    </div>
  );
}

function imageStageStyle(image: MediaLightboxImage | undefined) {
  if (!image?.width || !image.height || image.width <= 0 || image.height <= 0) {
    return undefined;
  }

  return {
    "--media-lightbox-width": `${image.width}px`,
    "--media-lightbox-aspect-ratio": `${image.width} / ${image.height}`,
  } as CSSProperties;
}
