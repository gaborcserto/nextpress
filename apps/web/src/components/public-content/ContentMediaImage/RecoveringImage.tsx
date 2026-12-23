"use client";

type RecoveringImageProps = {
  src: string;
  srcSet: string | undefined;
  alt: string | undefined;
  width: number | undefined;
  height: number | undefined;
  onFailed: () => void;
  className?: string;
  style?: React.CSSProperties;
  loading?: "eager" | "lazy";
  sizes?: string;
};

// The responsive image. A failed load, including one that finished before hydration attached the
// handler, reports to the parent, which switches to a fallback source once.
export function RecoveringImage({
  onFailed,
  alt,
  ...props
}: RecoveringImageProps) {
  return (
    // The existing derivative descriptors provide width candidates; Next Image's
    // unoptimized mode does not emit a responsive srcset for them.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={(element) => {
        // A derivative can fail before hydration attaches the error handler.
        if (
          element?.complete &&
          element.currentSrc &&
          element.naturalWidth === 0
        ) {
          onFailed();
        }
      }}
      {...props}
      alt={alt}
      onError={onFailed}
    />
  );
}
