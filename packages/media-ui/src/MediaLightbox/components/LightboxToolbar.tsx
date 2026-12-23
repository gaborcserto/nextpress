import styles from "../MediaLightbox.module.css";
import { CloseIcon, ThumbnailsIcon } from "./LightboxIcons";

import type { RefObject } from "react";

import type { MediaLightboxLabels } from "../MediaLightbox.types";

// Counter, thumbnail-strip toggle and close control. The toggle appears only with a thumbnail strip.
export function LightboxToolbar({
  counter,
  thumbnails,
  stripVisible,
  stripId,
  labels,
  closeRef,
  closeButtonClassName,
  onToggleStrip,
  onClose,
}: {
  counter: string | null;
  thumbnails: boolean;
  stripVisible: boolean;
  stripId: string;
  labels: Pick<MediaLightboxLabels, "thumbnails" | "close">;
  closeRef: RefObject<HTMLButtonElement | null>;
  closeButtonClassName: string | undefined;
  onToggleStrip: () => void;
  onClose: () => void;
}) {
  return (
    <div className={styles.toolbar}>
      {counter && (
        <p className={styles.counter} aria-live="polite" aria-atomic="true">
          {counter}
        </p>
      )}
      {thumbnails && (
        <button
          type="button"
          className={styles.control}
          aria-label={labels.thumbnails}
          aria-expanded={stripVisible}
          aria-controls={stripVisible ? stripId : undefined}
          onClick={onToggleStrip}
        >
          <ThumbnailsIcon />
        </button>
      )}
      <button
        ref={closeRef}
        type="button"
        className={
          closeButtonClassName
            ? `${styles.control} ${closeButtonClassName}`
            : styles.control
        }
        aria-label={labels.close}
        onClick={onClose}
      >
        <CloseIcon />
      </button>
    </div>
  );
}
