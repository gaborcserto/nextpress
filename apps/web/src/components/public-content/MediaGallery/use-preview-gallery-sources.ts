import { useEffect, type Dispatch, type SetStateAction } from "react";

import type { GalleryImage } from "@nextpress/shared/media";

import type { PreviewMediaLoader } from "../ContentMediaImage/ContentMediaImage.types";

export type PreviewSources = Record<
  string,
  { thumbnail?: string; original?: string; failed?: boolean }
>;

type SetPreviewSources = Dispatch<SetStateAction<PreviewSources>>;

/** Loads every thumbnail in order; object URLs live until the viewer leaves the gallery. */
export function usePreviewThumbnails({
  images,
  load,
  setSources,
}: {
  images: readonly GalleryImage[];
  load: PreviewMediaLoader;
  setSources: SetPreviewSources;
}) {
  useEffect(() => {
    const abort = new AbortController();
    const urls: string[] = [];

    async function thumbnails() {
      for (const image of images) {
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
  }, [images, load, setSources]);
}

/** Loads the active image at full size; animated GIFs and failures are marked unavailable instead. */
export function usePreviewOriginal({
  active,
  load,
  attempt,
  setSources,
}: {
  active: GalleryImage | undefined;
  load: PreviewMediaLoader;
  attempt: number;
  setSources: SetPreviewSources;
}) {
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
  }, [active, load, attempt, setSources]);
}
