"use client";

import { ContentMediaImage } from "../ContentMediaImage";
import { GalleryImageTrigger } from "./GalleryImageTrigger";

import type { GalleryImage } from "@nextpress/shared/media";
import type { MouseEvent } from "react";

// How one image opens: not at all, through the editor's preview viewer, or through its public link.
export type GalleryItemMode = "static" | "preview" | "link";

export function GalleryItem({
  image,
  viewerIndex,
  mode,
  onOpenPreview,
  onOpenLink,
}: {
  image: GalleryImage;
  viewerIndex: number;
  mode: GalleryItemMode;
  onOpenPreview: (index: number) => void;
  onOpenLink: (event: MouseEvent<HTMLAnchorElement>, index: number) => void;
}) {
  return (
    <li>
      <figure>
        <GalleryImageTrigger
          image={image}
          viewerIndex={viewerIndex}
          mode={mode}
          onOpenPreview={onOpenPreview}
          onOpenLink={onOpenLink}
        >
          <ContentMediaImage
            src={image.url}
            variants={image.variants}
            variantEdge={320}
            gif={image.gif}
            alt={image.alt ?? ""}
            width={image.width ?? 1200}
            height={image.height ?? 800}
            sizes="(max-width: 50rem) 50vw, 33vw"
          />
        </GalleryImageTrigger>
        {image.caption && <figcaption>{image.caption}</figcaption>}
      </figure>
    </li>
  );
}
