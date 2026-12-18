import { selectImageVariant, type ImageVariant } from "@nextpress/shared/media";
import Image from "next/image";
import { useState } from "react";

import { useTranslations } from "@/lib/i18n/use-translations";
import { safeImageUrl } from "@/lib/security/image-url";

export function MediaThumbnail({
  asset,
  showGif = false,
  className,
}: {
  showGif?: boolean;
  className?: string;
  asset: {
    id: string;
    url: string;
    mime?: string | null;
    alt?: string | null;
    width?: number | null;
    height?: number | null;
    variants?: ImageVariant[];
  };
}) {
  const [failedVariant, setFailedVariant] = useState<string | null>(null);
  const [unavailableSource, setUnavailableSource] = useState<string | null>(
    null,
  );
  const text = useTranslations("media");
  const url =
    asset.url === `/media/${asset.id}`
      ? `/api/media/${asset.id}`
      : safeImageUrl(asset.url);

  if (!url) {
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

  if (asset.mime === "image/gif" && !showGif) {
    return (
      <span className="grid aspect-[4/3] place-items-center rounded-md bg-(--surface-subtle)">
        GIF
      </span>
    );
  }

  const variant =
    asset.url === `/media/${asset.id}` && asset.mime !== "image/gif"
      ? selectImageVariant(asset.variants, 320)
      : undefined;
  const variantUrl = variant ? `${url}/variants/${variant.id}` : null;
  const source = variantUrl && failedVariant !== variantUrl ? variantUrl : url;

  if (unavailableSource === source) {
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
