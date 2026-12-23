import { selectImageVariant, type ImageVariant } from "@nextpress/shared/media";
import Image from "next/image";
import { useState } from "react";

import { useTranslations } from "@/lib/i18n/use-translations";
import { safeImageUrl } from "@/lib/security/image-url";

type ThumbnailAsset = {
  id: string;
  url: string;
  mime?: string | null;
  alt?: string | null;
  width?: number | null;
  height?: number | null;
  variants?: ImageVariant[];
};

export function MediaThumbnail({
  asset,
  showGif = false,
  className,
}: {
  showGif?: boolean;
  className?: string;
  asset: ThumbnailAsset;
}) {
  const [failedVariant, setFailedVariant] = useState<string | null>(null);
  const [unavailableSource, setUnavailableSource] = useState<string | null>(
    null,
  );
  const url = thumbnailUrl(asset);

  if (!url) {
    return <UnavailableThumbnail className={className} />;
  }

  if (asset.mime === "image/gif" && !showGif) {
    return <GifPlaceholder />;
  }

  const { variantUrl, source } = thumbnailSource(asset, url, failedVariant);

  if (unavailableSource === source) {
    return <UnavailableThumbnail className={className} />;
  }

  return (
    <span
      className={`relative block aspect-[4/3] w-full overflow-hidden rounded-md border border-(--surface-border) bg-(--surface-subtle) ${className ?? ""}`}
    >
      <Image
        src={source}
        alt={asset.alt ?? ""}
        fill
        sizes="(max-width: 640px) 50vw, 240px"
        loading="lazy"
        unoptimized
        onError={() => {
          if (variantUrl && source === variantUrl) {
            setFailedVariant(variantUrl);
          } else {
            setUnavailableSource(source);
          }
        }}
        className="object-contain"
      />
    </span>
  );
}

/** The library variant that fits the thumbnail, unless it failed to load; the original image is the fallback. */
function thumbnailSource(
  asset: ThumbnailAsset,
  url: string,
  failedVariant: string | null,
) {
  const variant =
    isLibraryAsset(asset) && asset.mime !== "image/gif"
      ? selectImageVariant(asset.variants, 320)
      : undefined;
  const variantUrl = variant ? `${url}/variants/${variant.id}` : null;
  const source = variantUrl && failedVariant !== variantUrl ? variantUrl : url;

  return { variantUrl, source };
}

/** Library assets are served from the API; any other URL must pass the image URL check. */
function isLibraryAsset(asset: ThumbnailAsset) {
  return asset.url === `/media/${asset.id}`;
}

function thumbnailUrl(asset: ThumbnailAsset) {
  return isLibraryAsset(asset)
    ? `/api/media/${asset.id}`
    : safeImageUrl(asset.url);
}

function UnavailableThumbnail({ className }: { className?: string }) {
  const text = useTranslations("media");

  return (
    <span
      className={`grid aspect-[4/3] w-full place-items-center rounded-md border border-(--surface-border) bg-(--surface-subtle) p-2 text-sm text-(--text-muted) ${className ?? ""}`}
      role="img"
      aria-label={text("imageUnavailable")}
    >
      {text("imageUnavailable")}
    </span>
  );
}

function GifPlaceholder() {
  return (
    <span className="grid aspect-[4/3] place-items-center rounded-md bg-(--surface-subtle)">
      GIF
    </span>
  );
}
