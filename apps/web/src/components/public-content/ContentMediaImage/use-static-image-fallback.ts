"use client";

import { useState } from "react";

// Tracks which derivative or original has failed to load. A failed derivative falls back to the original;
// a failed original is unavailable.
export function useStaticImageFallback(src: string) {
  const [failedVariant, setFailedVariant] = useState<string | null>(null);
  const [unavailableSource, setUnavailableSource] = useState<string | null>(
    null,
  );

  return {
    failedVariant,
    unavailable: unavailableSource === src,
    markFailed(hasFallback: boolean) {
      if (hasFallback) {
        setFailedVariant(src);
      } else {
        setUnavailableSource(src);
      }
    },
  };
}
