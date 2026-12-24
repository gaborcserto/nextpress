import { richContentMediaIds } from "@nextpress/shared/content";
import {
  maxStoredMediaBytes,
  MediaInputMimeSchema,
} from "@nextpress/shared/media";
import {
  pageMediaIds,
  readPageDocument,
} from "@nextpress/shared/page-document";

import type { PublicHomepage } from "@nextpress/shared/api-contracts";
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

/**
 * The covers of the stories a Home page draft shows. The editor's preview loader serves them the way it
 * serves the edited record's own images, so a selected story's cover renders in Live Preview.
 */
export function homepageMediaIds(homepage: PublicHomepage | undefined) {
  const ids = new Set<string>();

  for (const cover of homepageCovers(homepage)) {
    const id = /^\/media\/([^/?#]+)/.exec(cover.url)?.[1];

    if (id) {
      ids.add(id);
    }
  }

  return ids;
}

export function homepageMediaVariants(homepage: PublicHomepage | undefined) {
  const allowed = new Set<string>();

  for (const cover of homepageCovers(homepage)) {
    const id = /^\/media\/([^/?#]+)/.exec(cover.url)?.[1];

    for (const variant of cover.variants ?? []) {
      if (id) {
        allowed.add(`${id}:${variant.id}`);
      }
    }
  }

  return allowed;
}

function homepageCovers(homepage: PublicHomepage | undefined) {
  if (!homepage) {
    return [];
  }

  const stories = [
    ...homepage.carousel,
    ...homepage.featured,
    ...homepage.latest,
    ...homepage.categories.flatMap(({ posts }) => posts),
  ];

  return stories.flatMap(({ cover }) => (cover ? [cover] : []));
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
