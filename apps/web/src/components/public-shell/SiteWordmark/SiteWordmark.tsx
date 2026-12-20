/**
 * The site identity is the configured site name. A name that is exactly "NextPress" keeps
 * the product's accent dot, which templates colour through their accent token.
 */
export function SiteWordmark({ siteName }: { siteName: string }) {
  const isNextPress = siteName.trim().toLowerCase() === "nextpress";

  return (
    <span data-nextpress={isNextPress}>
      {siteName}
      {isNextPress ? (
        <span data-wordmark-dot aria-hidden="true">
          .
        </span>
      ) : null}
    </span>
  );
}
