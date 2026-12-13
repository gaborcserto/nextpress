"use client";

import { useEffect, useState } from "react";

import { GalleryLightbox } from "./GalleryLightbox";

import type { GalleryImage } from "@nextpress/shared/media";

import type { PreviewMediaLoader } from "../ContentMediaImage/ContentMediaImage.types";

type Sources = Record<
  string,
  { thumbnail?: string; original?: string; failed?: boolean }
>;

export function PreviewGalleryLightbox({
  images,
  index,
  load,
  onIndexChange,
  onClose,
}: {
  images: readonly GalleryImage[];
  index: number;
  load: PreviewMediaLoader;
  onIndexChange: (index: number) => void;
  onClose: () => void;
}) {
  const [sources, setSources] = useState<Sources>({});
  const [attempt, setAttempt] = useState(0);
  // The host keys this viewer by the snapshot so byte URLs share its lifetime.
  const [galleryImages] = useState(images);

  useEffect(() => {
    const abort = new AbortController();
    const urls: string[] = [];

    async function thumbnails() {
      for (const image of galleryImages) {
        const bytes = await load(image.id, abort.signal, false).catch(
          () => null,
        );

        if (abort.signal.aborted) {
          return;
        }

        if (bytes) {
          const url = URL.createObjectURL(new Blob([bytes]));
          urls.push(url);
          setSources((current) => ({
            ...current,
            [image.id]: { ...current[image.id], thumbnail: url },
          }));
        }
      }
    }

    void thumbnails();

    return () => {
      abort.abort();
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [galleryImages, load]);

  const activeIndex = Math.min(index, Math.max(galleryImages.length - 1, 0));
  const active = galleryImages[activeIndex];
  useEffect(() => {
    if (!active) {
      return;
    }

    const abort = new AbortController();
    let url: string | undefined;
    void load(active.id, abort.signal, true)
      .catch(() => null)
      .then((bytes) => {
        if (abort.signal.aborted) {
          return;
        }

        const signature = bytes && new TextDecoder().decode(bytes.slice(0, 6));

        if (!bytes || signature === "GIF87a" || signature === "GIF89a") {
          setSources((current) => ({
            ...current,
            [active.id]: { ...current[active.id], failed: true },
          }));

          return;
        }

        url = URL.createObjectURL(new Blob([bytes]));
        setSources((current) => ({
          ...current,
          [active.id]: { ...current[active.id], original: url, failed: false },
        }));
      });

    return () => {
      abort.abort();

      if (url) {
        URL.revokeObjectURL(url);
        setSources((current) => ({
          ...current,
          [active.id]: { ...current[active.id], original: undefined },
        }));
      }
    };
  }, [active, load, attempt]);

  return (
    <GalleryLightbox
      images={galleryImages.map((image) => ({
        id: image.id,
        alt: image.alt ?? "",
        caption: image.caption,
        width: image.width,
        height: image.height,
        src:
          sources[image.id]?.original ?? sources[image.id]?.thumbnail ?? null,
        previewSrc: sources[image.id]?.thumbnail,
        unavailable: sources[image.id]?.failed,
      }))}
      index={activeIndex}
      onIndexChange={onIndexChange}
      onRetry={() => {
        if (!active) {
          return;
        }

        setSources((current) => ({
          ...current,
          [active.id]: { ...current[active.id], failed: false },
        }));
        setAttempt((value) => value + 1);
      }}
      onClose={onClose}
    />
  );
}
