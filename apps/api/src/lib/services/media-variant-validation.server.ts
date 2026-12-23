import "server-only";

import {
  imageVariantConfig,
  maxStoredMediaBytes,
  type ImageVariantId,
} from "@nextpress/shared/media";
import sharp from "sharp";

import { maxImagePixels } from "./media-image.server";
import {
  acquireImageProcessingSlot,
  releaseImageProcessingSlot,
} from "./media-processing-capacity.server";
import { derivativeStorage } from "./media-storage.server";

type StoredVariantRecord = {
  key: string;
  variant: ImageVariantId;
  width: number;
  height: number;
  size: number;
  mime: string;
  format: string;
};

type VariantCheck = "valid" | "invalid" | "storage_error";

/** Confirm a stored derivative still matches its row and decodes as the same WebP image. */
export async function validateStoredVariant(
  variant: StoredVariantRecord,
): Promise<"busy" | VariantCheck> {
  if (!acquireImageProcessingSlot()) {
    return "busy";
  }

  try {
    const read = await readDerivative(variant.key);

    if (read === "invalid" || read === "storage_error") {
      return read;
    }

    if (!hasStoredShape(read.bytes, variant)) {
      return "invalid";
    }

    return decodesAsRecorded(read.bytes, variant);
  } finally {
    releaseImageProcessingSlot();
  }
}

/** A missing file is a stale row; any other read failure is a storage problem to retry. */
async function readDerivative(
  key: string,
): Promise<{ bytes: Buffer | null } | "invalid" | "storage_error"> {
  try {
    return {
      bytes: await derivativeStorage.readBounded(key, maxStoredMediaBytes),
    };
  } catch (error) {
    return error instanceof Error && "code" in error && error.code === "ENOENT"
      ? "invalid"
      : "storage_error";
  }
}

function hasStoredShape(
  bytes: Buffer | null,
  variant: StoredVariantRecord,
): bytes is Buffer {
  const dimension = imageVariantConfig.presets[variant.variant];

  return (
    bytes !== null &&
    bytes.length === variant.size &&
    variant.mime === "image/webp" &&
    variant.format === "webp" &&
    variant.width >= 1 &&
    variant.height >= 1 &&
    Math.max(variant.width, variant.height) <= dimension
  );
}

async function decodesAsRecorded(
  bytes: Buffer,
  variant: StoredVariantRecord,
): Promise<VariantCheck> {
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
}
