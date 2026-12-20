"use client";

import { usePathname } from "next/navigation";
import { useSyncExternalStore, type ReactNode } from "react";

import {
  isArticlePath,
  READER_ENTRY_EVENT,
  readListingEntry,
} from "@/components/public-content/ReaderSession/reader-session";
import { LocaleLink as Link } from "@/lib/i18n/client";
import { stripLocalePrefix } from "@/lib/i18n/routing";

function subscribeToReaderEntry(onChange: () => void) {
  window.addEventListener(READER_ENTRY_EVENT, onChange);

  return () => window.removeEventListener(READER_ENTRY_EVENT, onChange);
}

/**
 * The listing path a Minimal article was opened from. Other templates keep the conventional
 * matching, so this returns null for them.
 */
function readerOriginPath(): string | null {
  if (document.documentElement.dataset.websiteTemplate !== "minimal") {
    return null;
  }

  const entry = readListingEntry();

  return entry ? stripLocalePrefix(entry.href.split("?")[0]) : null;
}

export function NavigationLink({
  href,
  children,
  newTab,
  className,
}: {
  href: string;
  newTab?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const currentPath = usePathname();
  const pathname = currentPath ? stripLocalePrefix(currentPath) : currentPath;
  const origin = useSyncExternalStore(
    subscribeToReaderEntry,
    readerOriginPath,
    () => null,
  );
  // An open article keeps the navigation of the listing it came from. Without one (a direct
  // link), the story list is the destination, so Posts is the default.
  const activePath =
    currentPath && isArticlePath(currentPath) ? (origin ?? "/posts") : pathname;
  const targetPath = stripLocalePrefix(href);
  const activeRoute =
    activePath === targetPath ||
    (targetPath !== "/" && activePath?.startsWith(`${targetPath}/`));
  const current = activePath === targetPath;

  return (
    <Link
      href={href}
      className={className}
      target={newTab ? "_blank" : undefined}
      rel={newTab ? "noopener noreferrer" : undefined}
      aria-current={current ? "page" : undefined}
      data-active-route={activeRoute ? "true" : undefined}
    >
      {children}
    </Link>
  );
}
