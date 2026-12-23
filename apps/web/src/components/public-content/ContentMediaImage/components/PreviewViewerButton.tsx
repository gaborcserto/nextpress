"use client";

import { useTranslations } from "@/lib/i18n/client";

import styles from "./PreviewImage.module.css";
import { usePreviewViewer } from "./use-preview-viewer";
import { GalleryLightbox } from "../../MediaGallery/GalleryLightbox";

import type { ReactNode } from "react";

import type { PreviewMediaLoader } from "../ContentMediaImage.types";

// The preview canvas opens the full-size image in the lightbox; the button keeps the image's accessible name.
export function PreviewViewerButton({
  id,
  alt,
  width,
  height,
  load,
  canvas,
}: {
  id: string;
  alt: string;
  width: number;
  height: number;
  load: PreviewMediaLoader;
  canvas: ReactNode;
}) {
  const text = useTranslations("lightbox");
  const { viewerUrl, viewerLoading, viewerError, openViewer, closeViewer } =
    usePreviewViewer(id, load);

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
