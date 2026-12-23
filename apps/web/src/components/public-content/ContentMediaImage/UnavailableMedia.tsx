// The frame kept in place of an image that cannot be loaded, so the layout does not collapse.
export function UnavailableMedia({
  alt,
  width,
  height,
}: {
  alt: string | undefined;
  width: number | null | undefined;
  height: number | null | undefined;
}) {
  return (
    <span
      role={alt ? "img" : undefined}
      aria-label={alt || undefined}
      aria-hidden={!alt || undefined}
      style={{
        display: "block",
        width: "100%",
        aspectRatio: `${width} / ${height}`,
        backgroundColor: "var(--color-surface-muted)",
      }}
    />
  );
}
