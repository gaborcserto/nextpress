import { stripLocalePrefix } from "@/lib/i18n/routing";

/**
 * The listing the reader was opened from. Only listing pages write it, so previous and next
 * articles keep the original entry context for the whole reading session.
 */
export type ListingEntry = { href: string; scrollY: number };

const ENTRY_KEY = "np-reader-entry";
const RESTORE_KEY = "np-reader-restore";
export const READER_ENTRY_EVENT = "np-reader-entry-change";

function read(key: string): unknown {
  try {
    const raw = window.sessionStorage.getItem(key);

    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: ListingEntry | null) {
  try {
    if (value) {
      window.sessionStorage.setItem(key, JSON.stringify(value));
    } else {
      window.sessionStorage.removeItem(key);
    }
  } catch {
    // Storage can be blocked; the reader then falls back to the story list.
  }
}

function isListingEntry(value: unknown): value is ListingEntry {
  if (!value || typeof value !== "object") {
    return false;
  }

  const { href, scrollY } = value as Record<string, unknown>;

  return (
    typeof href === "string" &&
    href.startsWith("/") &&
    !href.startsWith("//") &&
    typeof scrollY === "number" &&
    Number.isFinite(scrollY) &&
    scrollY >= 0
  );
}

export function readListingEntry(): ListingEntry | null {
  const value = read(ENTRY_KEY);

  return isListingEntry(value) ? value : null;
}

/** Writes the current listing and announces a change of listing to subscribed navigation. */
export function writeListingEntry(entry: ListingEntry) {
  const previous = readListingEntry();

  write(ENTRY_KEY, entry);

  if (previous?.href !== entry.href) {
    window.dispatchEvent(new Event(READER_ENTRY_EVENT));
  }
}

export function clearListingEntry() {
  if (readListingEntry()) {
    write(ENTRY_KEY, null);
    window.dispatchEvent(new Event(READER_ENTRY_EVENT));
  }
}

export function setScrollRestore(entry: ListingEntry) {
  write(RESTORE_KEY, entry);
}

/**
 * The saved scroll position for the listing being shown. It is read without being consumed, because
 * React can run an effect twice; clearScrollRestore ends it once the position has been applied.
 */
export function readScrollRestore(href: string): number | null {
  const value = read(RESTORE_KEY);

  return isListingEntry(value) && value.href === href ? value.scrollY : null;
}

export function clearScrollRestore() {
  write(RESTORE_KEY, null);
}

/** How this document was loaded: a typed or followed link is "navigate", a refresh is "reload". */
export function documentNavigationType(): string | undefined {
  const [entry] = window.performance.getEntriesByType(
    "navigation",
  ) as PerformanceNavigationTiming[];

  return entry?.type;
}

/** A single story page, with or without a locale prefix; listing pages such as /posts are excluded. */
export function isArticlePath(path: string): boolean {
  return /^\/posts\/[^/]+$/.test(stripLocalePrefix(path));
}
