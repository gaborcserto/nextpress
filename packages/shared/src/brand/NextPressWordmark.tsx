/**
 * Which surface the wordmark sits on. "page" follows the page colour scheme;
 * "inverse" stays white on fixed dark surfaces.
 */
export type NextPressWordmarkTone = "page" | "inverse";

/** Canonical NextPress wordmark with a theme-aware name and fixed orange dot. */
export function NextPressWordmark({
  tone,
  className,
}: {
  tone: NextPressWordmarkTone;
  className?: string;
}) {
  return (
    <span
      className={[
        "nextpress-wordmark",
        tone === "inverse"
          ? "nextpress-wordmark-inverse"
          : "nextpress-wordmark-page",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      nextpress
      <span className="nextpress-wordmark-dot" aria-hidden="true">
        .
      </span>
    </span>
  );
}
