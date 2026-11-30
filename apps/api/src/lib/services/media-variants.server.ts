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

type VariantResult =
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
    const parsed = MediaInputMimeSchema.safeParse(mime);

    if (
      !parsed.success ||
      bytes.length === 0 ||
      bytes.length > maxStoredMediaBytes
    ) {
      throw new ImageVariantError("invalid_source");
    }

    let width: number;
    let height: number;

    try {
      const { image, metadata, frameHeight } = await inspectMediaImage(
        bytes,
        parsed.data,
      );

      const rotated =
        metadata.orientation !== undefined &&
        metadata.orientation >= 5 &&
        metadata.orientation <= 8;
      width = rotated ? frameHeight : metadata.width;
      height = rotated ? metadata.width : frameHeight;
      // Decode the entire input, including GIF frames, even if all presets skip.
      await image.clone().timeout({ seconds: 10 }).raw().toBuffer();
    } catch {
      throw new ImageVariantError("invalid_source");
    }

    for (const [id, dimension] of Object.entries(
      imageVariantConfig.presets,
    ) as [ImageVariantId, number][]) {
      if (requested && !requested.has(id)) {
        continue;
      }

      if (Math.max(width, height) <= dimension && parsed.data !== "image/gif") {
        await consume({ id, status: "skipped", reason: "canonical" });
        continue;
      }

      // GIF stills need one output even when the canonical has the same dimensions.
      if (
        parsed.data === "image/gif" &&
        Math.max(width, height) <= dimension &&
        id !== "thumbnail"
      ) {
        await consume({
          id,
          status: "skipped",
          reason:
            Math.max(width, height) <= imageVariantConfig.presets.thumbnail
              ? "static_thumbnail"
              : "canonical",
        });
        continue;
      }

      let result: VariantResult;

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

        result =
          data.length > maxStoredMediaBytes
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
        result = { id, status: "failed", reason: "processing" };
      }

      await consume(result);
    }
  } finally {
    releaseImageProcessingSlot();
  }
}
