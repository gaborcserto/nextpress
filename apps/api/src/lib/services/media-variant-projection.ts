import { ImageVariantIdSchema } from "@nextpress/shared/media";

type VariantData = {
  variant: string;
  version: number;
  sourceKey: string;
  width: number;
  height: number;
  mime: string;
  size: number;
};

export function projectVariantDescriptors(
  mediaId: string,
  sourceKey: string | null,
  variants: readonly VariantData[] = [],
  pathPrefix = "/media",
) {
  if (!sourceKey) {
    return [];
  }

  return variants.flatMap((variant) => {
    const parsed = ImageVariantIdSchema.safeParse(variant.variant);

    if (
      !parsed.success ||
      variant.sourceKey !== sourceKey ||
      variant.mime !== "image/webp"
    ) {
      return [];
    }

    return [
      {
        id: parsed.data,
        version: variant.version,
        width: variant.width,
        height: variant.height,
        mime: variant.mime,
        size: variant.size,
        url: `${pathPrefix}/${encodeURIComponent(mediaId)}/variants/${parsed.data}`,
      },
    ];
  });
}
