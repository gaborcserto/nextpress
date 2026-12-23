"use client";

import { useId, useRef, useState } from "react";

import { MediaModal } from "../MediaModal";
import { LightboxCaption } from "./components/LightboxCaption";
import { LightboxStage } from "./components/LightboxStage";
import { LightboxThumbnails } from "./components/LightboxThumbnails";
import { LightboxToolbar } from "./components/LightboxToolbar";
import { useLightboxNavigation } from "./hooks/useLightboxNavigation";
import { useSwipeNavigation } from "./hooks/useSwipeNavigation";
import styles from "./MediaLightbox.module.css";

import type { RefObject } from "react";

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
  const [stripVisible, setStripVisible] = useState(true);
  const stripId = useId();
  const total = images.length;
  const position = activeIndex(index, total);
  const image = images[position];
  const { viewerRef, navigate, retryImage, handleKeyDown } =
    useLightboxNavigation({ position, total, onIndexChange, onRetry });
  const swipe = useSwipeNavigation(navigate);
  const multiple = total > 1;

  return (
    <div
      ref={viewerRef}
      className={styles.viewer}
      tabIndex={-1}
      onKeyDown={handleKeyDown}
    >
      <LightboxToolbar
        counter={multiple ? labels.counter(position + 1, total) : null}
        thumbnails={multiple && thumbnails}
        stripVisible={stripVisible}
        stripId={stripId}
        labels={labels}
        closeRef={closeRef}
        closeButtonClassName={closeButtonClassName}
        onToggleStrip={() => setStripVisible(!stripVisible)}
        onClose={onClose}
      />
      <figure className={styles.figure}>
        <LightboxStage
          image={image}
          total={total}
          labels={labels}
          swipe={swipe}
          onNavigate={navigate}
          onRetry={retryImage}
        />
        <LightboxCaption image={image} captionId={captionId} />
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
