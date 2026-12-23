"use client";

import { useContext, useMemo, useState } from "react";

import { UiText } from "@/lib/i18n/client";

import { PreviewMediaContext } from "../ContentMediaImage";
import { GalleryItem, type GalleryItemMode } from "./GalleryItem";
import { GalleryViewers } from "./GalleryViewers";
import styles from "./MediaGallery.module.css";

import type { GalleryImage } from "@nextpress/shared/media";
import type { MouseEvent } from "react";

/**
 * Server-rendered gallery. With `lightbox`, each still image links to its
 * public original, so it works without JavaScript; after hydration the link
 * opens the shared viewer instead. GIFs keep their on-demand playback control
 * and stay out of the viewer, which would otherwise start them automatically.
 */
export function MediaGallery({
  images = [],
  lightbox = false,
  previewViewer = false,
}: {
  images?: GalleryImage[];
  lightbox?: boolean;
  previewViewer?: boolean;
}) {
  const load = useContext(PreviewMediaContext);
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const viewable = useMemo(() => images.filter(({ gif }) => !gif), [images]);
  const previewLoader = previewViewer ? load : null;

  if (!images.length) {
    return (
      <p>
        <UiText id="pages.galleryEmpty" />
      </p>
    );
  }

  function openViewer(event: MouseEvent<HTMLAnchorElement>, index: number) {
    if (!isPlainPrimaryClick(event)) {
      return;
    }

    event.preventDefault();
    event.currentTarget.focus();
    setOpenIndex(index);
  }

  return (
    <>
      <ul className={styles.gallery}>
        {images.map((image) => {
          const viewerIndex =
            lightbox || previewLoader ? viewable.indexOf(image) : -1;

          return (
            <GalleryItem
              key={image.id}
              image={image}
              viewerIndex={viewerIndex}
              mode={galleryItemMode(viewerIndex, previewLoader !== null)}
              onOpenPreview={setOpenIndex}
              onOpenLink={openViewer}
            />
          );
        })}
      </ul>
      <GalleryViewers
        lightbox={lightbox}
        previewLoader={previewLoader}
        viewable={viewable}
        openIndex={openIndex}
        onIndexChange={setOpenIndex}
        onClose={() => setOpenIndex(null)}
      />
    </>
  );
}

function galleryItemMode(
  viewerIndex: number,
  previewLoaded: boolean,
): GalleryItemMode {
  if (viewerIndex < 0) {
    return "static";
  }

  return previewLoaded ? "preview" : "link";
}

// Modified or non-primary clicks keep the browser behaviour, such as opening the original in a new tab.
function isPlainPrimaryClick(event: MouseEvent) {
  return (
    event.button === 0 &&
    !event.altKey &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.shiftKey
  );
}
