import { useEffect } from "react";

import { startPreviewBridge } from "./live-preview-bridge";
import {
  useFullscreenKeys,
  useAcknowledgedSaveRevision,
} from "./live-preview-hooks";
import { previewSnapshotFrom } from "./live-preview-snapshot";

import type { AcknowledgedSave, SavedContent } from "./live-preview-hooks";
import type { PreviewSnapshot, PreviewValues } from "./live-preview-snapshot";
import type {
  LivePreviewDelivery,
  LivePreviewView,
} from "./live-preview-state";

/** Keeps the snapshot the preview shows in step with the editor, debounced so typing does not flood the frame. */
function useSnapshotSync(
  live: boolean,
  values: PreviewValues | undefined,
  saved: PreviewSnapshot | null,
  currentSnapshot: { current: PreviewSnapshot | null },
) {
  useEffect(() => {
    const debounce = window.setTimeout(() => {
      currentSnapshot.current =
        live && values ? previewSnapshotFrom(values, saved) : saved;
    }, 250);

    return () => clearTimeout(debounce);
  }, [live, values, saved, currentSnapshot]);
}

/** The bridge reports readiness, expiry and a stalled start into the preview status. */
function statusCallbacks(setStatus: LivePreviewDelivery["setStatus"]) {
  return {
    onReady: () => setStatus("ready"),
    onExpired: () => setStatus("expired"),
    onTimeout: () =>
      setStatus((previous) =>
        previous === "loading" ? "unavailable" : previous,
      ),
  };
}

/** Runs the preview bridge while the preview is open, for the current session. Locale changes restart it through the retry key. */
function usePreviewBridge({
  open,
  delivery,
  origin,
  kind,
}: {
  open: boolean;
  delivery: LivePreviewDelivery;
  origin: string | undefined;
  kind: "pages" | "posts";
}) {
  const {
    session,
    retryKey,
    setStatus,
    readyWindows,
    previewFrame,
    previewWindow,
    currentSnapshot,
    currentHomepageDraft,
  } = delivery;

  useEffect(() => {
    if (!open || !origin) {
      return;
    }

    return startPreviewBridge({
      origin,
      session,
      kind,
      snapshot: currentSnapshot,
      homepage: currentHomepageDraft,
      readyWindows: readyWindows.current,
      frame: previewFrame,
      popup: previewWindow,
      ...statusCallbacks(setStatus),
    });
  }, [
    open,
    origin,
    session,
    kind,
    retryKey,
    currentSnapshot,
    currentHomepageDraft,
    readyWindows,
    previewFrame,
    previewWindow,
    setStatus,
  ]);
}

/** The effects that keep the preview in step with the editor, the saved revision, fullscreen and delivery. */
export function useLivePreviewLifecycle({
  view,
  delivery,
  origin,
  kind,
  values,
  saved,
  id,
  snapshot,
  privateSnapshot,
  savedContent,
  setAcknowledgedSave,
}: {
  view: LivePreviewView;
  delivery: LivePreviewDelivery;
  origin: string | undefined;
  kind: "pages" | "posts";
  values: PreviewValues | undefined;
  saved: PreviewSnapshot | null;
  id: string | undefined;
  snapshot: PreviewSnapshot | undefined;
  privateSnapshot: PreviewSnapshot | undefined;
  savedContent: SavedContent;
  setAcknowledgedSave: (saved: AcknowledgedSave) => void;
}) {
  useFullscreenKeys(
    view.fullscreen,
    view.setFullscreen,
    delivery.fullscreenTrigger,
  );
  useSnapshotSync(delivery.live, values, saved, delivery.currentSnapshot);
  useAcknowledgedSaveRevision({
    open: view.open,
    id,
    snapshot,
    privateSnapshot,
    savedContent,
    retryKey: delivery.retryKey,
    setAcknowledgedSave,
    setSavedUnavailable: delivery.setSavedUnavailable,
  });
  usePreviewBridge({ open: view.open, delivery, origin, kind });
}
