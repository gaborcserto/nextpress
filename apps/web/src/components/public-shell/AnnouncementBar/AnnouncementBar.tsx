"use client";

import { useSyncExternalStore } from "react";

import { useTranslations } from "@/lib/i18n/client";

import type { PublicAnnouncement } from "@/lib/content/public-content.server";

type AnnouncementClasses = {
  root: string;
  text: string;
  link: string;
  dismiss: string;
};

const STORAGE_PREFIX = "nextpress:announcement-dismissed:";
const DISMISS_EVENT = "nextpress:announcement-dismissed";

/** Dismissal is read from storage on the client only; the server renders the announcement. */
function subscribeToDismissal(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(DISMISS_EVENT, onChange);

  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(DISMISS_EVENT, onChange);
  };
}

/**
 * Stable identity for one announcement. Dismissal is remembered per visitor; editing the text or
 * the link produces a new identity, so a changed announcement is shown again.
 */
export function announcementIdentity({
  text,
  linkUrl,
  linkLabel,
}: PublicAnnouncement) {
  const source = `${text}\n${linkLabel ?? ""}\n${linkUrl ?? ""}`;
  let hash = 5381;

  for (let index = 0; index < source.length; index += 1) {
    hash = ((hash << 5) + hash + source.charCodeAt(index)) | 0;
  }

  return `${STORAGE_PREFIX}${(hash >>> 0).toString(36)}`;
}

function readDismissed(key: string) {
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    // Storage can be unavailable in private windows; the announcement then stays visible.
    return false;
  }
}

function writeDismissed(key: string) {
  try {
    window.localStorage.setItem(key, "1");
  } catch {
    // The dismissal lasts for this page view only when storage is unavailable.
  }
}

export function AnnouncementBar({
  announcement,
  classes,
}: {
  announcement: PublicAnnouncement | null;
  classes: AnnouncementClasses;
}) {
  const translate = useTranslations();
  const key = announcement ? announcementIdentity(announcement) : null;

  const dismissed = useSyncExternalStore(
    subscribeToDismissal,
    () => key !== null && readDismissed(key),
    () => false,
  );

  if (!announcement || dismissed) {
    return null;
  }

  return (
    <section
      className={classes.root}
      aria-label={translate("announcement.label")}
    >
      <p className={classes.text}>{announcement.text}</p>
      {announcement.linkUrl && announcement.linkLabel ? (
        <a
          className={classes.link}
          href={announcement.linkUrl}
          rel="noopener noreferrer"
        >
          {announcement.linkLabel}
        </a>
      ) : null}
      {announcement.dismissible ? (
        <button
          type="button"
          className={classes.dismiss}
          aria-label={translate("announcement.dismiss")}
          onClick={() => {
            if (key) {
              writeDismissed(key);
              window.dispatchEvent(new Event(DISMISS_EVENT));
            }
          }}
        >
          <span aria-hidden="true">×</span>
        </button>
      ) : null}
    </section>
  );
}
