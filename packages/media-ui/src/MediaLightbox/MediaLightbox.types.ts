/**
 * One image in the viewer. URLs must already point at the host's authorized
 * delivery path; the viewer never rewrites them.
 */
export type MediaLightboxImage = {
  /** Stable identity; loading state and thumbnails are keyed by it. */
  id: string;
  src: string | null;
  unavailable?: boolean;
  /** Width candidates for the display image, chosen by the browser. */
  srcSet?: string;
  /** Small image shown while the display image loads and in the thumbnail strip. */
  previewSrc?: string;
  alt: string;
  /** Intrinsic size; reserves the image box and prevents enlargement. */
  width?: number | null;
  height?: number | null;
  title?: string | null;
  /** Optional intrinsic dimensions shown directly below the title. */
  dimensions?: string | null;
  caption?: string | null;
};

/** Localized text supplied by the host application's catalog. */
export type MediaLightboxLabels = {
  close: string;
  previous: string;
  next: string;
  loading: string;
  error: string;
  retry: string;
  /** Names the thumbnail navigation and its show/hide control. */
  thumbnails: string;
  /** A full sentence, for example "Image 2 of 5"; announced on navigation. */
  counter: (position: number, total: number) => string;
};

export type MediaLightboxProps = {
  open: boolean;
  onClose: () => void;
  /** Accessible name of the dialog, such as the gallery title or "Image viewer". */
  label: string;
  labels: MediaLightboxLabels;
  images: readonly MediaLightboxImage[];
  /** Controlled active image; out-of-range values are clamped. */
  index: number;
  onIndexChange: (index: number) => void;
  onRetry?: (index: number) => void;
  /** Offers the optional thumbnail strip for galleries with several images. */
  thumbnails?: boolean;
  /** Host class for additional styling; visual roles are CSS custom properties. */
  className?: string;
  /** Host class for the close control, used to match the host icon-button style. */
  closeButtonClassName?: string;
};
