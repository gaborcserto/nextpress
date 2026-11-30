import "server-only";

import {
  imageVariantConfig,
  maxStoredMediaBytes,
} from "@nextpress/shared/media";
import sharp from "sharp";

import { maxImagePixels } from "./media-image.server";
import {
  acquireImageProcessingSlot,
  releaseImageProcessingSlot,
} from "./media-processing-capacity.server";
import { derivativeStorage } from "./media-storage.server";

import type { ImageVariantId } from "@nextpress/shared/media";

export async function validateStoredVariant(variant: {
  key: string;
  variant: ImageVariantId;
  width: number;
  height: number;
  size: number;
  mime: string;
  format: string;
}) {
  if (!acquireImageProcessingSlot()) {
    return "busy";
  }

  try {
    let bytes: Buffer | null;

    try {
      bytes = await derivativeStorage.readBounded(
        variant.key,
        maxStoredMediaBytes,
      );
    } catch (error) {
      if (
        error instanceof Error &&
        "code" in error &&
        error.code === "ENOENT"
      ) {
        return "invalid";
      }

      return "storage_error";
    }

    const dimension = imageVariantConfig.presets[variant.variant];

    if (
      !bytes ||
      bytes.length !== variant.size ||
      variant.mime !== "image/webp" ||
      variant.format !== "webp" ||
      variant.width < 1 ||
      variant.height < 1 ||
      Math.max(variant.width, variant.height) > dimension
    ) {
      return "invalid";
    }

    try {
      const image = sharp(bytes, {
        limitInputPixels: maxImagePixels,
        failOn: "warning",
        animated: true,
      });

      const metadata = await image.metadata();

      if (
        metadata.format !== "webp" ||
        (metadata.pages ?? 1) !== 1 ||
        metadata.width !== variant.width ||
        metadata.height !== variant.height
      ) {
        return "invalid";
      }

      await image.timeout({ seconds: 10 }).raw().toBuffer();

      return "valid";
    } catch (error) {
      if (
        error instanceof Error &&
        /timeout|memory|alloc|resource/i.test(error.message)
      ) {
        return "storage_error";
      }

      return "invalid";
    }
  } finally {
    releaseImageProcessingSlot();
  }
}
