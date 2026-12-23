import "server-only";

import {
  imageVariantConfig,
  maxStoredMediaBytes,
  MediaInputMimeSchema,
} from "@nextpress/shared/media";
import sharp from "sharp";

import { inspectMediaImage, maxImagePixels } from "./media-image.server";
import {
  acquireImageProcessingSlot,
  releaseImageProcessingSlot,
} from "./media-processing-capacity.server";

import type { ImageVariantId } from "@nextpress/shared/media";

export type VariantResult =
  | {
      id: ImageVariantId;
      status: "skipped";
      reason: "canonical" | "static_thumbnail";
    }
  | {
      id: ImageVariantId;
      status: "failed";
      reason: "processing" | "output_limit";
    }
  | {
      id: ImageVariantId;
      status: "generated";
      version: number;
      data: Buffer;
      width: number;
      height: number;
      format: "webp";
      mime: "image/webp";
      size: number;
    };

export class ImageVariantError extends Error {
  constructor(readonly code: "busy" | "invalid_source") {
    super(code);
  }
}

// The callback consumes each output before the next one is encoded.
export async function processImageVariants(
  bytes: Buffer,
  mime: string,
  consume: (result: VariantResult) => Promise<void>,
  requested?: ReadonlySet<ImageVariantId>,
) {
  if (!acquireImageProcessingSlot()) {
    throw new ImageVariantError("busy");
  }

  try {
    const source = await inspectSource(bytes, mime);

    for (const [id, dimension] of Object.entries(
      imageVariantConfig.presets,
    ) as [ImageVariantId, number][]) {
      if (requested && !requested.has(id)) {
        continue;
      }

      const reason = skipReason(id, dimension, source);

      if (reason) {
        await consume({ id, status: "skipped", reason });
        continue;
      }

      await consume(await renderVariant(bytes, id, dimension));
    }
  } finally {
    releaseImageProcessingSlot();
  }
}

async function inspectSource(bytes: Buffer, mime: string) {
  const parsed = MediaInputMimeSchema.safeParse(mime);

  if (
    !parsed.success ||
    bytes.length === 0 ||
    bytes.length > maxStoredMediaBytes
  ) {
    throw new ImageVariantError("invalid_source");
  }

  try {
    const { image, metadata, frameHeight } = await inspectMediaImage(
      bytes,
      parsed.data,
    );

    const rotated =
      metadata.orientation !== undefined &&
      metadata.orientation >= 5 &&
      metadata.orientation <= 8;
    // Decode the entire input, including GIF frames, even if all presets skip.
    await image.clone().timeout({ seconds: 10 }).raw().toBuffer();

    return {
      mime: parsed.data,
      width: rotated ? frameHeight : metadata.width,
      height: rotated ? metadata.width : frameHeight,
    };
  } catch {
    throw new ImageVariantError("invalid_source");
  }
}

/** A preset is skipped when the canonical source already fits it; animated GIFs keep one still per preset. */
function skipReason(
  id: ImageVariantId,
  dimension: number,
  source: { mime: string; width: number; height: number },
): "canonical" | "static_thumbnail" | undefined {
  const longestEdge = Math.max(source.width, source.height);

  if (longestEdge <= dimension && source.mime !== "image/gif") {
    return "canonical";
  }

  if (
    source.mime === "image/gif" &&
    longestEdge <= dimension &&
    id !== "thumbnail"
  ) {
    return longestEdge <= imageVariantConfig.presets.thumbnail
      ? "static_thumbnail"
      : "canonical";
  }

  return undefined;
}

async function renderVariant(
  bytes: Buffer,
  id: ImageVariantId,
  dimension: number,
): Promise<VariantResult> {
  try {
    const { data, info } = await sharp(bytes, {
      limitInputPixels: maxImagePixels,
      failOn: "warning",
      pages: 1,
    })
      .autoOrient()
      .resize(dimension, dimension, {
        fit: imageVariantConfig.fit,
        withoutEnlargement: imageVariantConfig.withoutEnlargement,
      })
      .webp({ quality: 80, effort: 2 })
      .timeout({ seconds: 10 })
      .toBuffer({ resolveWithObject: true });

    return data.length > maxStoredMediaBytes
      ? { id, status: "failed", reason: "output_limit" }
      : {
          id,
          status: "generated",
          version: imageVariantConfig.version,
          data,
          width: info.width,
          height: info.height,
          format: "webp",
          mime: "image/webp",
          size: data.length,
        };
  } catch {
    return { id, status: "failed", reason: "processing" };
  }
}
