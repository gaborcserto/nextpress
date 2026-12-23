import {
  clearScrollRestore,
  isArticlePath,
  writeListingEntry,
} from "./reader-session";

/** Frames during which the saved position is re-applied while the listing settles. */
const RESTORE_FRAMES = 60;

const INPUT_EVENTS = ["wheel", "touchstart", "keydown", "pointerdown"] as const;

/**
 * Records the listing's scroll position under its captured href. The href is
 * captured by the caller: while the next page loads, this listing's scroll
 * listener can still fire after the location has changed, and that position
 * must not be written under the new URL.
 */
export function trackListingScroll(href: string) {
  let frame = 0;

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

  return () => {
    window.removeEventListener("scroll", onScroll);
    cancelAnimationFrame(frame);
  };
}

/**
 * Next resets the scroll position when the listing commits, which can happen
 * after the tracker's effect. The saved position is re-applied for a short
 * period; visitor input or the end of that period finishes the restore.
 */
export function restoreListingScroll(target: number | null) {
  if (target === null) {
    return () => {};
  }

  let attempts = 0;
  let restoreFrame = 0;

  const detach = () => {
    cancelAnimationFrame(restoreFrame);
    INPUT_EVENTS.forEach((event) => window.removeEventListener(event, finish));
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

  INPUT_EVENTS.forEach((event) =>
    window.addEventListener(event, finish, { passive: true }),
  );
  restoreFrame = requestAnimationFrame(restore);

  // A cleanup from a repeated effect only detaches the restore; it keeps the saved position.
  return detach;
}
