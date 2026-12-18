import { useEffect, useState } from "react";

import type { RefObject } from "react";

/**
 * Detects whether a scrollable element is scrolled past a threshold.
 * The sticky header stays transparent at the top of the page and only takes
 * its surface, border and shadow once content has moved underneath it.
 */
export function useStickyScrolled(
  ref?: RefObject<HTMLElement | null>,
  threshold = 24,
) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const el = ref?.current || window;

    const onScroll = () => {
      const offset = ref?.current?.scrollTop ?? window.scrollY;
      setScrolled(offset > threshold);
    };
    onScroll();
    el.addEventListener("scroll", onScroll, { passive: true });

    return () => el.removeEventListener("scroll", onScroll);
  }, [ref, threshold]);

  return scrolled;
}
