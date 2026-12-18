"use client";

import { useEffect, useId, useRef, useState } from "react";

import { MediaModal } from "../MediaModal";
import {
  CloseIcon,
  NextIcon,
  PreviousIcon,
  ThumbnailsIcon,
} from "./components/LightboxIcons";
import { LightboxImage } from "./components/LightboxImage";
import { LightboxThumbnails } from "./components/LightboxThumbnails";
import { useSwipeNavigation } from "./hooks/useSwipeNavigation";
import styles from "./MediaLightbox.module.css";

import type { CSSProperties, KeyboardEvent, RefObject } from "react";

import type { MediaLightboxProps } from "./MediaLightbox.types";

/**
 * Full-viewport image viewer on top of `MediaModal`. Hosts own data fetching,
 * authorization, variant selection and the active index; the viewer owns
 * presentation, navigation input and per-image loading state. Like
 * `MediaModal`, nothing inside renders or loads until opened, and viewer
 * state starts fresh on every opening.
 */
export function MediaLightbox({
  open,
  onClose,
  label,
  className,
  closeButtonClassName,
  ...viewer
}: MediaLightboxProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const captionId = useId();
  const image = viewer.images[activeIndex(viewer.index, viewer.images.length)];

  return (
    <MediaModal
      open={open}
      onClose={onClose}
      aria-label={label}
      aria-describedby={image?.caption ? captionId : undefined}
      initialFocusRef={closeRef}
      className={
        className ? `${styles.lightbox} ${className}` : styles.lightbox
      }
    >
      <LightboxViewer
        {...viewer}
        closeButtonClassName={closeButtonClassName}
        onClose={onClose}
        closeRef={closeRef}
        captionId={captionId}
      />
    </MediaModal>
  );
}

type ViewerProps = Omit<MediaLightboxProps, "open" | "label" | "className"> & {
  closeRef: RefObject<HTMLButtonElement | null>;
  captionId: string;
};

function LightboxViewer({
  images,
  index,
  onIndexChange,
  onRetry,
  onClose,
  labels,
  thumbnails = false,
  closeButtonClassName,
  closeRef,
  captionId,
}: ViewerProps) {
  const viewerRef = useRef<HTMLDivElement>(null);
  const [stripVisible, setStripVisible] = useState(true);
  const stripId = useId();
  const total = images.length;
  const position = activeIndex(index, total);
  const image = images[position];
  const stageStyle = imageStageStyle(image);
  const multiple = total > 1;
  const swipe = useSwipeNavigation(navigate);

  // Controls can disappear under focus (a shrinking collection, a retried
  // error); keep focus inside the viewer instead of on the inert document.
  useEffect(() => {
    const viewer = viewerRef.current;

    if (viewer && !viewer.contains(document.activeElement)) {
      viewer.focus();
    }
  });

  function navigate(direction: 1 | -1) {
    if (multiple) {
      onIndexChange((position + direction + total) % total);
    }
  }

  function focusViewer() {
    viewerRef.current?.focus();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const direction =
      event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;

    if (
      !direction ||
      event.defaultPrevented ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      editsText(event.target)
    ) {
      return;
    }

    event.preventDefault();
    navigate(direction);
  }

  return (
    <div
      ref={viewerRef}
      className={styles.viewer}
      tabIndex={-1}
      onKeyDown={handleKeyDown}
    >
      <div className={styles.toolbar}>
        {multiple && (
          <p className={styles.counter} aria-live="polite" aria-atomic="true">
            {labels.counter(position + 1, total)}
          </p>
        )}
        {multiple && thumbnails && (
          <button
            type="button"
            className={styles.control}
            aria-label={labels.thumbnails}
            aria-expanded={stripVisible}
            aria-controls={stripVisible ? stripId : undefined}
            onClick={() => setStripVisible(!stripVisible)}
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
      <figure className={styles.figure}>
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
              onRetry={() => {
                focusViewer();
                onRetry?.(position);
              }}
            />
          )}
          {multiple && (
            <>
              <button
                type="button"
                className={`${styles.control} ${styles.previous}`}
                aria-label={labels.previous}
                onClick={() => navigate(-1)}
              >
                <PreviousIcon />
              </button>
              <button
                type="button"
                className={`${styles.control} ${styles.next}`}
                aria-label={labels.next}
                onClick={() => navigate(1)}
              >
                <NextIcon />
              </button>
            </>
          )}
        </div>
        {(image?.title || image?.dimensions || image?.caption) && (
          <figcaption className={styles.caption}>
            {image.title && <p className={styles.title}>{image.title}</p>}
            {image.dimensions && (
              <p className={styles.dimensions}>{image.dimensions}</p>
            )}
            {image.caption && <p id={captionId}>{image.caption}</p>}
          </figcaption>
        )}
      </figure>
      {multiple && thumbnails && stripVisible && (
        <LightboxThumbnails
          id={stripId}
          images={images}
          index={position}
          labels={labels}
          onSelect={onIndexChange}
        />
      )}
    </div>
  );
}

function activeIndex(index: number, total: number) {
  return Math.min(Math.max(Math.trunc(index) || 0, 0), Math.max(total - 1, 0));
}

function imageStageStyle(
  image: MediaLightboxProps["images"][number] | undefined,
) {
  if (!image?.width || !image.height || image.width <= 0 || image.height <= 0) {
    return undefined;
  }

  return {
    "--media-lightbox-width": `${image.width}px`,
    "--media-lightbox-aspect-ratio": `${image.width} / ${image.height}`,
  } as CSSProperties;
}

/* Arrow keys move the caret in editable fields; leave them alone there. */
function editsText(target: EventTarget) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      target.matches("input, textarea, select, [role='textbox']"))
  );
}
