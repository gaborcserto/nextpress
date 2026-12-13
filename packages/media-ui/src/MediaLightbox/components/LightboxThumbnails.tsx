import { useLayoutEffect, useRef } from "react";

import styles from "../MediaLightbox.module.css";

import type {
  MediaLightboxImage,
  MediaLightboxLabels,
} from "../MediaLightbox.types";

/**
 * Optional strip for direct selection. Buttons keep the natural Tab order and
 * mark the active image with `aria-current`; thumbnails load lazily from the
 * host's preview source.
 */
export function LightboxThumbnails({
  id,
  images,
  index,
  labels,
  onSelect,
}: {
  id: string;
  images: readonly MediaLightboxImage[];
  index: number;
  labels: Pick<MediaLightboxLabels, "thumbnails" | "counter">;
  onSelect: (index: number) => void;
}) {
  const listRef = useRef<HTMLOListElement>(null);

  // Scroll only the strip; scrollIntoView could also move the dialog.
  useLayoutEffect(() => {
    const list = listRef.current;
    const active = list?.children[index];

    if (!list || !active) {
      return;
    }

    const visible = list.getBoundingClientRect();
    const item = active.getBoundingClientRect();

    if (item.left < visible.left) {
      list.scrollLeft -= visible.left - item.left;
    } else if (item.right > visible.right) {
      list.scrollLeft += item.right - visible.right;
    }
  }, [index]);

  return (
    <nav id={id} className={styles.thumbnails} aria-label={labels.thumbnails}>
      <ol ref={listRef} className={styles.thumbnailList}>
        {images.map((image, position) => (
          <li key={image.id}>
            <button
              type="button"
              className={styles.thumbnail}
              aria-label={labels.counter(position + 1, images.length)}
              aria-current={position === index ? "true" : undefined}
              onClick={() => onSelect(position)}
            >
              {(image.previewSrc ?? image.src) && (
                <img
                  src={image.previewSrc ?? image.src ?? undefined}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                />
              )}
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}
