import {
  AnnouncementSettingsSchema,
  type AnnouncementSettings as AnnouncementValue,
} from "@nextpress/shared/homepage-settings";
import { useCallback, useEffect, useMemo, useState } from "react";
import { z } from "zod";

import { jsonFetcher } from "@/lib/api";
import { apiErrorMessageKey } from "@/lib/i18n/errors";
import { useTranslations } from "@/lib/i18n/use-translations";
import { showToast } from "@/ui/utils";

const endpoint = "/api/admin/settings/announcement";

export type AnnouncementState = {
  draft: AnnouncementValue | null;
  dirty: boolean;
  pending: boolean;
  loadFailed: boolean;
  patch: (update: Partial<AnnouncementValue>) => void;
  retry: () => void;
  /** Saves the draft through the existing announcement endpoint; resolves to whether it was stored. */
  save: () => Promise<boolean>;
};

/**
 * The announcement keeps its own endpoint and validation, but is saved by the page's Save changes
 * action, so a visibility switch never needs a second save button.
 */
export function useAnnouncementSettings(): AnnouncementState {
  const translate = useTranslations();
  const [saved, setSaved] = useState<AnnouncementValue | null>(null);
  const [draft, setDraft] = useState<AnnouncementValue | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [pending, setPending] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    fetchAnnouncement(controller.signal)
      .then((settings) => {
        setSaved(settings);
        setDraft(settings);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setLoadFailed(true);
        }
      });

    return () => controller.abort();
  }, [attempt]);

  const dirty = useMemo(
    () =>
      saved !== null &&
      draft !== null &&
      JSON.stringify(saved) !== JSON.stringify(draft),
    [saved, draft],
  );

  const patch = useCallback((update: Partial<AnnouncementValue>) => {
    setDraft((current) => (current ? { ...current, ...update } : current));
  }, []);

  const retry = useCallback(() => {
    setLoadFailed(false);
    setAttempt((value) => value + 1);
  }, []);

  const save = useCallback(async () => {
    if (!draft) {
      return true;
    }

    setPending(true);

    try {
      const settings = await storeAnnouncement(draft);

      setSaved(settings);
      setDraft(settings);

      return true;
    } catch (failure) {
      showToast(
        translate(apiErrorMessageKey(failure, "announcement.saveFailed")),
        "error",
      );

      return false;
    } finally {
      setPending(false);
    }
  }, [draft, translate]);

  return { draft, dirty, pending, loadFailed, patch, retry, save };
}

async function fetchAnnouncement(signal: AbortSignal) {
  const body = await jsonFetcher<unknown>(endpoint, {
    cache: "no-store",
    signal,
  });

  return parseAnnouncement(body);
}

async function storeAnnouncement(draft: AnnouncementValue) {
  const body = await jsonFetcher<unknown>(endpoint, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(draft),
  });

  return parseAnnouncement(body);
}

function parseAnnouncement(body: unknown): AnnouncementValue {
  const { settings } = z
    .object({ settings: AnnouncementSettingsSchema })
    .parse(body);

  return settings;
}
