import { GifPlayback } from "./GifPlayback";
import { PreviewViewerButton } from "./PreviewViewerButton";
import { usePreviewCanvas } from "./use-preview-canvas";

import type { ImageVariantId } from "@nextpress/shared/media";

import type { PreviewMediaLoader } from "../ContentMediaImage.types";

const MAX_PREVIEW_EDGE = 1024;

export function PreviewImage({
  id,
  width,
  height,
  alt,
  gif = false,
  load,
  viewer = false,
  variant,
}: {
  id: string;
  width: number;
  height: number;
  alt: string;
  gif?: boolean;
  load: PreviewMediaLoader;
  viewer?: boolean;
  variant?: ImageVariantId;
}) {
  const { ref, playback } = usePreviewCanvas({ id, load, gif, variant });

  if (playback?.loader === load) {
    return (
      <GifPlayback src={playback.url} alt={alt} width={width} height={height} />
    );
  }

  const scale = Math.min(1, MAX_PREVIEW_EDGE / Math.max(width, height));

  const canvas = (
    <canvas
      ref={ref}
      role={alt ? "img" : undefined}
      aria-label={alt || undefined}
      aria-hidden={!alt || undefined}
      style={{ width: "100%", height: "auto", display: "block" }}
      width={Math.max(1, Math.round(width * scale))}
      height={Math.max(1, Math.round(height * scale))}
    />
  );

  if (!viewer || !alt) {
    return canvas;
  }

  return (
    <PreviewViewerButton
      id={id}
      alt={alt}
      width={width}
      height={height}
      load={load}
      canvas={canvas}
    />
  );
}
