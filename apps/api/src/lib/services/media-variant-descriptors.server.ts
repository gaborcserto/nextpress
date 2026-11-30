import "server-only";

import { prisma } from "@nextpress/db/src/client";
import { imageVariantConfig } from "@nextpress/shared/media";

import { projectVariantDescriptors } from "./media-variant-projection";

export { projectVariantDescriptors };

export async function attachVariantDescriptors<
  T extends { id: string; key: string | null },
>(items: T[]) {
  if (!items.length) {
    return items;
  }

  const variants = await prisma.mediaVariant.findMany({
    where: {
      mediaId: { in: items.map(({ id }) => id) },
      version: imageVariantConfig.version,
    },
    select: {
      mediaId: true,
      variant: true,
      version: true,
      sourceKey: true,
      width: true,
      height: true,
      mime: true,
      size: true,
    },
  });

  return items.map(({ key, ...item }) => ({
    ...item,
    variants: projectVariantDescriptors(
      item.id,
      key,
      variants.filter((variant) => variant.mediaId === item.id),
      "/api/media",
    ),
  }));
}
