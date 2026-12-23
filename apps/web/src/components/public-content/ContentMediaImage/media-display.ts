import { MediaIdSchema } from "@nextpress/shared/media";

// Dimensions to display: the stored media size when it is valid, otherwise the markup's own size.
export function displayDimensions(
  metadata: { width: number | null; height: number | null } | undefined,
  width: number,
  height: number,
) {
  const valid =
    metadata &&
    metadata.width !== null &&
    metadata.height !== null &&
    metadata.width > 0 &&
    metadata.height > 0;

  return {
    width: valid ? (metadata.width ?? width) : width,
    height: valid ? (metadata.height ?? height) : height,
  };
}

// Public media sources are /media/{id}; only a valid id links the image to its stored metadata.
export function mediaIdFromSource(src: string) {
  if (!src.startsWith("/media/")) {
    return undefined;
  }

  const parsed = MediaIdSchema.safeParse(src.slice(7));

  return parsed.success ? parsed.data : undefined;
}
