import type { ImageVariant, ImageVariantId } from "@nextpress/shared/media";
import type { ImageProps } from "next/image";

export type PreviewMediaLoader = (
  id: string,
  signal: AbortSignal,
  original?: boolean,
  variant?: ImageVariantId,
) => Promise<ArrayBuffer | null>;

export type MediaProps = Pick<
  ImageProps,
  "alt" | "loading" | "sizes" | "style"
> & {
  src: string;
  gif?: boolean;
  width: number;
  height: number;
  variants?: readonly ImageVariant[];
  variantEdge?: number;
  viewer?: boolean;
};
