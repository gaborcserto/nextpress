"use client";

import { usePathname } from "next/navigation";
import { useId, useRef, useState } from "react";

import { useMessages } from "@/lib/i18n/client";

import { useNavigationOverlay } from "./use-navigation-overlay";

import type { ReactNode } from "react";

/**
 * Mobile disclosure for the site navigation. Templates position the panel; this component
 * owns the state, closes it on route change or Escape, and makes the page content inert.
 */
export function SiteNavigation({ children }: { children: ReactNode }) {
  const text = useMessages();
  const pathname = usePathname();
  const id = useId();
  const toggle = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [previousPath, setPreviousPath] = useState(pathname);

  if (pathname !== previousPath) {
    setPreviousPath(pathname);
    setOpen(false);
  }

  useNavigationOverlay({
    open,
    onEscape: () => {
      setOpen(false);
      toggle.current?.focus();
    },
  });

  return (
    <>
      <button
        ref={toggle}
        type="button"
        aria-controls={id}
        aria-expanded={open}
        aria-label={
          open
            ? text["accessibility.closeNavigation"]
            : text["accessibility.openNavigation"]
        }
        data-site-navigation-toggle
        onClick={() => setOpen((value) => !value)}
      >
        <span aria-hidden="true" data-site-navigation-icon />
      </button>
      <nav
        id={id}
        aria-label={text["accessibility.primaryNavigation"]}
        data-site-navigation
        data-open={open}
      >
        {children}
      </nav>
    </>
  );
}
