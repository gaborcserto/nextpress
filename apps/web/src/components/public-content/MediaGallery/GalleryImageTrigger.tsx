"use client";

import { useTranslations } from "@/lib/i18n/client";

import styles from "./MediaGallery.module.css";

import type { GalleryImage } from "@nextpress/shared/media";
import type { MouseEvent, ReactNode } from "react";

import type { GalleryItemMode } from "./GalleryItem";

// Wraps the image in the control that opens the viewer: the editor's preview button, the public link
// that the shared viewer intercepts after hydration, or nothing for a static image.
export function GalleryImageTrigger({
  image,
  viewerIndex,
  mode,
  onOpenPreview,
  onOpenLink,
  children,
}: {
  image: GalleryImage;
  viewerIndex: number;
  mode: GalleryItemMode;
  onOpenPreview: (index: number) => void;
  onOpenLink: (event: MouseEvent<HTMLAnchorElement>, index: number) => void;
  children: ReactNode;
}) {
  const text = useTranslations("lightbox");

  if (mode === "preview") {
    return (
      <button
        type="button"
        className={styles.previewOpen}
        aria-label={`${text("open", { current: viewerIndex + 1 })}${image.alt ? `: ${image.alt}` : ""}`}
        onClick={(event) => {
          event.currentTarget.focus();
          onOpenPreview(viewerIndex);
        }}
      >
        {children}
      </button>
    );
  }

  if (mode === "link") {
    return (
      <a
        href={image.url}
        className={styles.open}
        aria-label={
          image.alt ? undefined : text("open", { current: viewerIndex + 1 })
        }
        onClick={(event) => onOpenLink(event, viewerIndex)}
      >
        {children}
      </a>
    );
  }

  return children;
}
