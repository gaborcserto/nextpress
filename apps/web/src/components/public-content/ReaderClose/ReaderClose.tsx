"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, type MouseEvent, type ReactNode } from "react";

import {
  readListingEntry,
  setScrollRestore,
} from "@/components/public-content/ReaderSession/reader-session";
import { LocaleLink as Link } from "@/lib/i18n/client";

/** Matches the reader's exit animation; the navigation waits for it unless motion is reduced. */
const CLOSE_DURATION_MS = 240;

/**
 * Closes the reader to the listing it was opened from, at the scroll position it had. The story
 * list is the fallback only when no listing was recorded (a direct link or a new session).
 * Modified clicks keep the plain link behavior, so new tabs still open the article.
 */
export function ReaderClose({
  href,
  children,
  className,
}: {
  href: string;
  children: ReactNode;
  className?: string;
}) {
  const router = useRouter();
  const anchor = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape" && anchor.current) {
        anchor.current.click();
      }
    }

    window.addEventListener("keydown", closeOnEscape);

    return () => window.removeEventListener("keydown", closeOnEscape);
  }, []);

  function close(event: MouseEvent<HTMLAnchorElement>) {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }

    event.preventDefault();

    const origin = readListingEntry();
    const fallback = new URL(event.currentTarget.href);
    const destination = origin
      ? origin.href
      : `${fallback.pathname}${fallback.search}`;

    const panel = event.currentTarget.closest("[data-reader-panel]");
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    if (origin) {
      setScrollRestore(origin);
    }

    panel?.setAttribute("data-state", "closing");

    const leave = () => router.push(destination);

    if (reducedMotion) {
      leave();
    } else {
      window.setTimeout(leave, CLOSE_DURATION_MS);
    }
  }

  return (
    <Link ref={anchor} href={href} className={className} onClick={close}>
      {children}
    </Link>
  );
}
