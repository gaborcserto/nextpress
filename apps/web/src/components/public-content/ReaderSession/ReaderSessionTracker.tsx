"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

import { restoreListingScroll, trackListingScroll } from "./listing-scroll";
import {
  clearListingEntry,
  documentNavigationType,
  isArticlePath,
  readScrollRestore,
} from "./reader-session";

/** Set once this document has run its first effect; later pathname changes are in-app navigation. */
let documentStarted = false;

function currentHref() {
  return `${window.location.pathname}${window.location.search}`;
}

/**
 * Keeps the listing the reader can return to. Listing pages record their href and scroll
 * position; article pages record nothing, so previous and next stories keep the original entry.
 * A listing reached by closing the reader restores the saved scroll position after its content
 * is ready.
 */
export function ReaderSessionTracker() {
  const pathname = usePathname();

  useEffect(() => {
    const firstRun = !documentStarted;

    documentStarted = true;

    if (isArticlePath(pathname)) {
      // A story opened by a typed or followed link has no listing to return to in this document.
      if (firstRun && documentNavigationType() === "navigate") {
        clearListingEntry();
      }

      return;
    }

    // The href is captured now, see trackListingScroll.
    const href = currentHref();
    const stopTracking = trackListingScroll(href);
    const stopRestore = restoreListingScroll(readScrollRestore(currentHref()));

    return () => {
      stopTracking();
      stopRestore();
    };
  }, [pathname]);

  return null;
}
