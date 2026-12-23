import { RevisionListSchema } from "@nextpress/shared/revisions";
import { useEffect, useState } from "react";

import type { Dispatch, RefObject, SetStateAction } from "react";

import type { PreviewSnapshot } from "./live-preview-snapshot";

export type FrontendAvailability = "checking" | "available" | "unavailable";

export type SavedContent = { title: string; slug: string } | undefined;

export type AcknowledgedSave = {
  snapshot: PreviewSnapshot;
  id: string;
  source: SavedContent;
};

const availabilityCheckInterval = 30_000;

/** Whether the public frontend answers with its availability flag set. */
async function frontendIsAvailable() {
  const response = await fetch("/api/frontend-availability", {
    cache: "no-store",
  });

  const body: unknown = await response.json();

  return (
    response.ok &&
    typeof body === "object" &&
    body !== null &&
    "available" in body &&
    body.available === true
  );
}

/** Polls the public frontend; when it stops answering, the preview closes instead of showing an error frame. */
export function useFrontendAvailability(
  origin: string | undefined,
  setOpen: Dispatch<SetStateAction<boolean>>,
  setFullscreen: Dispatch<SetStateAction<boolean>>,
) {
  const [availability, setAvailability] = useState<FrontendAvailability>(
    origin ? "checking" : "unavailable",
  );

  useEffect(() => {
    if (!origin) {
      return;
    }

    let active = true;
    let checking = false;

    async function checkFrontend() {
      if (checking || document.visibilityState === "hidden") {
        return;
      }

      checking = true;

      try {
        const available = await frontendIsAvailable();

        if (!available) {
          throw new Error("Public frontend unavailable");
        }

        if (active) {
          setAvailability("available");
        }
      } catch {
        if (active) {
          setAvailability("unavailable");
          setOpen(false);
          setFullscreen(false);
        }
      } finally {
        checking = false;
      }
    }

    void checkFrontend();
    const interval = window.setInterval(
      () => void checkFrontend(),
      availabilityCheckInterval,
    );

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [origin, setOpen, setFullscreen]);

  return availability;
}

/** Escape and leaving browser fullscreen both end the fullscreen preview and return focus to its trigger. */
export function useFullscreenKeys(
  fullscreen: boolean,
  setFullscreen: Dispatch<SetStateAction<boolean>>,
  fullscreenTrigger: RefObject<HTMLButtonElement | null>,
) {
  useEffect(() => {
    if (!fullscreen) {
      return;
    }

    fullscreenTrigger.current?.focus();

    function closeFullscreen(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setFullscreen(false);
        fullscreenTrigger.current?.focus();
      }
    }

    function onFullscreenChange() {
      if (!document.fullscreenElement) {
        setFullscreen(false);
        fullscreenTrigger.current?.focus();
      }
    }

    window.addEventListener("keydown", closeFullscreen);
    document.addEventListener("fullscreenchange", onFullscreenChange);

    return () => {
      window.removeEventListener("keydown", closeFullscreen);
      document.removeEventListener("fullscreenchange", onFullscreenChange);
    };
  }, [fullscreen, setFullscreen, fullscreenTrigger]);
}

/** The saved revision of a page, as the preview shows it when no snapshot is provided. */
async function loadSavedRevision(id: string, signal: AbortSignal) {
  const response = await fetch(`/api/pages/${id}/revisions`, {
    cache: "no-store",
    signal,
  });

  if (!response.ok) {
    throw new Error("Unable to load saved preview");
  }

  return RevisionListSchema.parse(await response.json()).current;
}

/** For a saved page without a provided snapshot, loads its current saved revision for the preview. */
export function useAcknowledgedSaveRevision({
  open,
  id,
  snapshot,
  privateSnapshot,
  savedContent,
  retryKey,
  setAcknowledgedSave,
  setSavedUnavailable,
}: {
  open: boolean;
  id: string | undefined;
  snapshot: PreviewSnapshot | undefined;
  privateSnapshot: PreviewSnapshot | undefined;
  savedContent: SavedContent;
  retryKey: number;
  setAcknowledgedSave: (saved: AcknowledgedSave) => void;
  setSavedUnavailable: (unavailable: boolean) => void;
}) {
  useEffect(() => {
    if (!open || !id || snapshot || privateSnapshot) {
      return;
    }

    const abort = new AbortController();

    void loadSavedRevision(id, abort.signal)
      .then((current) => {
        if (abort.signal.aborted) {
          return;
        }

        setAcknowledgedSave({ snapshot: current, id, source: savedContent });
        setSavedUnavailable(false);
      })
      .catch(() => {
        if (!abort.signal.aborted) {
          setSavedUnavailable(true);
        }
      });

    return () => abort.abort();
  }, [
    open,
    id,
    snapshot,
    savedContent,
    privateSnapshot,
    retryKey,
    setAcknowledgedSave,
    setSavedUnavailable,
  ]);
}
