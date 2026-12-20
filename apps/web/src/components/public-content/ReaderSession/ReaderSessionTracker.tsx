"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

import {
  clearListingEntry,
  documentNavigationType,
  isArticlePath,
  clearScrollRestore,
  readScrollRestore,
  writeListingEntry,
} from "./reader-session";

/** Set once this document has run its first effect; later pathname changes are in-app navigation. */
let documentStarted = false;

/** Frames during which the saved position is re-applied while the listing settles. */
const RESTORE_FRAMES = 60;

const INPUT_EVENTS = ["wheel", "touchstart", "keydown", "pointerdown"] as const;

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

    // The href is captured now: while the next page loads, this listing's scroll listener can still
    // fire after the location has changed, and that position must not be written under the new URL.
    const href = currentHref();
    let frame = 0;
    let restoreFrame = 0;

    const record = () => {
      if (isArticlePath(window.location.pathname)) {
        return;
      }

      writeListingEntry({ href, scrollY: window.scrollY });
    };

    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(record);
    };

    record();
    window.addEventListener("scroll", onScroll, { passive: true });

    const target = readScrollRestore(currentHref());

    let detachRestore = () => {};

    if (target !== null) {
      // Next resets the scroll position when the listing commits, which can happen after this effect.
      // The saved position is re-applied for a short period. Visitor input or the end of that period
      // finishes the restore; a cleanup from a repeated effect only detaches it.
      let attempts = 0;

      const detach = () => {
        cancelAnimationFrame(restoreFrame);
        INPUT_EVENTS.forEach((event) =>
          window.removeEventListener(event, finish),
        );
      };

      const finish = () => {
        detach();
        clearScrollRestore();
      };

      const restore = () => {
        window.scrollTo({ top: target, behavior: "instant" });

        attempts += 1;

        if (attempts < RESTORE_FRAMES) {
          restoreFrame = requestAnimationFrame(restore);
        } else {
          finish();
        }
      };

      detachRestore = detach;
      INPUT_EVENTS.forEach((event) =>
        window.addEventListener(event, finish, { passive: true }),
      );
      restoreFrame = requestAnimationFrame(restore);
    }

    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
      detachRestore();
    };
  }, [pathname]);

  return null;
}
