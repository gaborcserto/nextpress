"use client";

import { useEffect, useState } from "react";

import type { ReactNode } from "react";

/**
 * Sticky header that reports whether the page has scrolled, so templates can collapse
 * or elevate the bar. The attribute is only a visual state; navigation works without it.
 */
export function ScrollHeader({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    function sync() {
      setScrolled(window.scrollY > 5);
    }

    sync();
    window.addEventListener("scroll", sync, { passive: true });

    return () => window.removeEventListener("scroll", sync);
  }, []);

  return (
    <header className={className} data-scrolled={scrolled ? "true" : "false"}>
      {children}
    </header>
  );
}
