"use client";

import { useContext, useMemo, useState } from "react";

import { useTranslations } from "@/lib/i18n/client";

import { ContentMediaImage, PreviewMediaContext } from "../ContentMediaImage";
import { GalleryEmpty } from "./GalleryEmpty";
import { galleryLightboxImage, GalleryLightbox } from "./GalleryLightbox";
import styles from "./MediaGallery.module.css";
import { PreviewGalleryLightbox } from "./PreviewGalleryLightbox";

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
  const text = useTranslations("lightbox");
  const load = useContext(PreviewMediaContext);
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const viewable = useMemo(() => images.filter(({ gif }) => !gif), [images]);
  const viewerImages = useMemo(
    () => viewable.map(galleryLightboxImage),
    [viewable],
  );

  if (!images.length) {
    return <GalleryEmpty />;
  }

  function openViewer(event: MouseEvent<HTMLAnchorElement>, index: number) {
    if (
      event.button !== 0 ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    ) {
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
            lightbox || (previewViewer && load) ? viewable.indexOf(image) : -1;
          const media = (
            <ContentMediaImage
              src={image.url}
              variants={image.variants}
              variantEdge={320}
              gif={image.gif}
              alt={image.alt ?? ""}
              width={image.width ?? 1200}
              height={image.height ?? 800}
              sizes="(max-width: 43rem) 100vw, (max-width: 72rem) 50vw, 360px"
            />
          );

          return (
            <li key={image.id}>
              <figure>
                {viewerIndex < 0 ? (
                  media
                ) : previewViewer && load ? (
                  <button
                    type="button"
                    className={styles.previewOpen}
                    aria-label={`${text("open", { current: viewerIndex + 1 })}${image.alt ? `: ${image.alt}` : ""}`}
                    onClick={(event) => {
                      event.currentTarget.focus();
                      setOpenIndex(viewerIndex);
                    }}
                  >
                    {media}
                  </button>
                ) : (
                  <a
                    href={image.url}
                    className={styles.open}
                    aria-label={
                      image.alt
                        ? undefined
                        : text("open", { current: viewerIndex + 1 })
                    }
                    onClick={(event) => openViewer(event, viewerIndex)}
                  >
                    {media}
                  </a>
                )}
                {image.caption && <figcaption>{image.caption}</figcaption>}
              </figure>
            </li>
          );
        })}
      </ul>
      {lightbox && (
        <GalleryLightbox
          images={viewerImages}
          index={openIndex}
          onIndexChange={setOpenIndex}
          onClose={() => setOpenIndex(null)}
        />
      )}
      {previewViewer && load && openIndex !== null && (
        <PreviewGalleryLightbox
          key={JSON.stringify(viewable)}
          images={viewable}
          index={openIndex}
          load={load}
          onIndexChange={setOpenIndex}
          onClose={() => setOpenIndex(null)}
        />
      )}
    </>
  );
}
