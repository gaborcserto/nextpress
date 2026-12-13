import { richContentMediaIds } from "@nextpress/shared/content";
import {
  maxStoredMediaBytes,
  MediaInputMimeSchema,
} from "@nextpress/shared/media";
import {
  pageMediaIds,
  readPageDocument,
} from "@nextpress/shared/page-document";

import type { ImageVariantId } from "@nextpress/shared/media";
import type { LivePreviewSnapshot } from "@nextpress/shared/revisions";

export function previewMediaVariants(snapshot: LivePreviewSnapshot) {
  const allowed = new Set<string>();

  for (const image of [snapshot.cover, ...(snapshot.gallery ?? [])]) {
    if (image) {
      for (const variant of image.variants ?? []) {
        allowed.add(`${image.id}:${variant.id}`);
      }
    }
  }

  return allowed;
}

export function previewMediaIds(snapshot: LivePreviewSnapshot) {
  const ids = new Set(snapshot.gallery?.map(({ id }) => id));

  if (snapshot.cover) {
    ids.add(snapshot.cover.id);
  }

  for (const mediaId of [
    ...richContentMediaIds(snapshot.content),
    ...richContentMediaIds(snapshot.excerpt),
  ]) {
    ids.add(mediaId);
  }

  const document = snapshot.pageDocument
    ? readPageDocument(snapshot.pageDocument)
    : null;

  if (document?.supported) {
    for (const id of pageMediaIds(document.document)) {
      ids.add(id);
    }
  }

  return ids;
}

/**
 * Previews draw the thumbnail. A GIF thumbnail is a static first frame, so
 * opt-in GIF playback requests the original instead.
 */
export async function loadPreviewMedia(
  id: string,
  signal: AbortSignal,
  original = false,
  variant?: ImageVariantId,
) {
  const path = original
    ? `/api/media/${id}`
    : `/api/media/${id}/variants/${variant ?? "thumbnail"}`;

  try {
    const response = await fetch(path, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
      redirect: "error",
      cache: "no-store",
    });

    if (
      !response.ok ||
      !MediaInputMimeSchema.safeParse(response.headers.get("Content-Type"))
        .success
    ) {
      return null;
    }

    const bytes = await response.arrayBuffer();

    return bytes.byteLength <= maxStoredMediaBytes ? bytes : null;
  } catch {
    return null;
  }
}
