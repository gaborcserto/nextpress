import {
  MediaAssetSchema,
  MediaDetailsSchema,
  MediaEditSchema,
} from "@nextpress/shared/media";

import { jsonFetcher } from "@/lib/api";

/**
 * Alt text belongs to the media record, so saving it from the editor reads the
 * full metadata first; the metadata PATCH replaces every editable field.
 */
export async function saveCoverAltText(id: string, alt: string) {
  const endpoint = `/api/media/${id}/metadata`;
  const current = MediaDetailsSchema.parse(
    await jsonFetcher<unknown>(endpoint, { cache: "no-store" }),
  );
  const changes = MediaEditSchema.parse({
    title: current.title ?? null,
    alt: alt.trim() || null,
    caption: current.caption,
    description: current.description,
  });
  const saved = MediaAssetSchema.parse(
    await jsonFetcher<unknown>(endpoint, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(changes),
    }),
  );

  return saved.alt;
}
