"use client";

import { useRef, useState } from "react";

import {
  closeAfterDesktopHover,
  closeOnEscape,
  openOnDesktopHover,
  positionPanel,
  keepOneDropdownOpen,
} from "./menu-disclosure-behavior";
import { useMenuDisclosureLifecycle } from "./use-menu-disclosure-lifecycle";

import type { ReactNode } from "react";

export function MenuDisclosure({
  label,
  title,
  children,
  align = "center",
  showChevron = true,
}: {
  label?: string;
  title: ReactNode;
  children: ReactNode;
  align?: "start" | "center" | "end";
  showChevron?: boolean;
}) {
  const disclosure = useRef<HTMLDetailsElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  useMenuDisclosureLifecycle(disclosure);

  function handleToggle() {
    setIsOpen(disclosure.current?.open ?? false);
    positionPanel(disclosure.current);
    keepOneDropdownOpen(disclosure.current);
  }

  return (
    <details
      ref={disclosure}
      data-align={align}
      data-chevron={showChevron}
      onKeyDown={closeOnEscape}
      onToggle={handleToggle}
      onPointerEnter={(event) => openOnDesktopHover(event, disclosure.current)}
      onPointerLeave={(event) =>
        closeAfterDesktopHover(event, disclosure.current)
      }
    >
      <summary aria-label={label} aria-expanded={isOpen}>
        {title}
      </summary>
      {children}
    </details>
  );
}
