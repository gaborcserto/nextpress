import type { ImageVariantId } from "@nextpress/shared/media";

import type { PreviewMediaLoader } from "../ContentMediaImage.types";

export function isGifBytes(bytes: ArrayBuffer) {
  const signature = new TextDecoder().decode(bytes.slice(0, 6));

  return signature === "GIF87a" || signature === "GIF89a";
}

// Animated GIFs are returned as an object URL for playback; other images are painted onto the canvas.
export async function drawPreview(
  canvas: HTMLCanvasElement,
  options: {
    id: string;
    load: PreviewMediaLoader;
    gif: boolean;
    variant: ImageVariantId | undefined;
    signal: AbortSignal;
    onAnimated: (url: string) => void;
  },
) {
  const { id, load, gif, variant, signal, onAnimated } = options;

  try {
    // GIF thumbnails are static first frames; playback needs the original.
    const selected =
      variant && !gif ? await load(id, signal, false, variant) : null;
    const bytes = selected ?? (await load(id, signal, gif));

    if (!bytes || signal.aborted) {
      return;
    }

    if (isGifBytes(bytes)) {
      onAnimated(URL.createObjectURL(new Blob([bytes], { type: "image/gif" })));

      return;
    }

    await paintImage(canvas, bytes, signal);
  } catch {
    // Failed media keeps its accessible name and reserved space.
  }
}

async function paintImage(
  canvas: HTMLCanvasElement,
  bytes: ArrayBuffer,
  signal: AbortSignal,
) {
  const image = await createImageBitmap(new Blob([bytes]));

  try {
    if (!signal.aborted) {
      const scale = Math.min(
        canvas.width / image.width,
        canvas.height / image.height,
      );
      const drawnWidth = image.width * scale;
      const drawnHeight = image.height * scale;

      canvas
        .getContext("2d")
        ?.drawImage(
          image,
          (canvas.width - drawnWidth) / 2,
          (canvas.height - drawnHeight) / 2,
          drawnWidth,
          drawnHeight,
        );
    }
  } finally {
    image.close();
  }
}
