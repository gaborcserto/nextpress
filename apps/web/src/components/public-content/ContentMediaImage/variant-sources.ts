import {
  imageViewerSources,
  selectImageVariant,
} from "@nextpress/shared/media";

import type { ImageVariant } from "@nextpress/shared/media";

// The derivative to request first, the responsive candidates, and whether a derivative is in play.
// Once a derivative fails, the original is requested instead and no candidates are offered.
export function variantSources({
  src,
  hasMediaId,
  variants,
  variantEdge,
  failedVariant,
  displayWidth,
}: {
  src: string;
  hasMediaId: boolean;
  variants: readonly ImageVariant[] | undefined;
  variantEdge: number;
  failedVariant: string | null;
  displayWidth: number;
}) {
  const variant = hasMediaId
    ? selectImageVariant(variants, variantEdge)
    : undefined;
  const variantUrl = variant ? `${src}/variants/${variant.id}` : null;
  const source = failedVariant === src ? src : (variantUrl ?? src);
  const srcSet =
    hasMediaId && variants?.length && failedVariant !== src
      ? imageViewerSources({ width: displayWidth, variants }, src).srcSet
      : undefined;

  return { source, srcSet };
}
