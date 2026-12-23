import { useEffect, useRef, useState } from "react";

import type { HomepageDraft } from "./live-preview-bridge";
import type { PreviewSnapshot } from "./live-preview-snapshot";

export type PreviewStatus = "loading" | "unavailable" | "expired" | "ready";

/** Whether the preview is open, its layout, and the viewport and locale it renders with. */
export function useLivePreviewView(hasSnapshot: boolean) {
  const [open, setOpen] = useState(hasSnapshot);
  const [mobilePreview, setMobilePreview] = useState(hasSnapshot);
  const [fullscreen, setFullscreen] = useState(false);
  const [width, setWidth] = useState("100%");
  const [locale, setLocale] = useState("en");

  return {
    open,
    setOpen,
    mobilePreview,
    setMobilePreview,
    fullscreen,
    setFullscreen,
    width,
    setWidth,
    locale,
    setLocale,
  };
}

export type LivePreviewView = ReturnType<typeof useLivePreviewView>;

/** Delivery state for one preview session: its status, the live flag, the retry key and the refs the bridge reads. */
export function useLivePreviewDelivery(homepageDraft: HomepageDraft | null) {
  const [live, setLive] = useState(true);
  const [status, setStatus] = useState<PreviewStatus>("loading");
  const [savedUnavailable, setSavedUnavailable] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [session] = useState(() => crypto.randomUUID());
  const previewFrame = useRef<HTMLIFrameElement>(null);
  const previewPanel = useRef<HTMLElement>(null);
  const previewWindow = useRef<Window | null>(null);
  const fullscreenTrigger = useRef<HTMLButtonElement>(null);
  const readyWindows = useRef(new WeakSet<Window>());
  const currentSnapshot = useRef<PreviewSnapshot | null>(null);
  const currentHomepageDraft = useRef<HomepageDraft | null>(homepageDraft);

  useEffect(() => {
    currentHomepageDraft.current = homepageDraft;
  }, [homepageDraft]);

  return {
    live,
    setLive,
    status,
    setStatus,
    savedUnavailable,
    setSavedUnavailable,
    retryKey,
    setRetryKey,
    session,
    previewFrame,
    previewPanel,
    previewWindow,
    fullscreenTrigger,
    readyWindows,
    currentSnapshot,
    currentHomepageDraft,
  };
}

export type LivePreviewDelivery = ReturnType<typeof useLivePreviewDelivery>;

/** Opens or closes the fullscreen preview; the browser is asked for fullscreen, and the fixed panel remains when that is denied. */
async function toggleFullscreenMode({
  fullscreen,
  setFullscreen,
  fullscreenTrigger,
  previewPanel,
}: {
  fullscreen: boolean;
  setFullscreen: (value: boolean) => void;
  fullscreenTrigger: { current: HTMLButtonElement | null };
  previewPanel: { current: HTMLElement | null };
}) {
  if (fullscreen) {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    }

    setFullscreen(false);
    fullscreenTrigger.current?.focus();

    return;
  }

  setFullscreen(true);

  try {
    await previewPanel.current?.requestFullscreen();
  } catch {
    // The fixed viewport panel remains available when fullscreen is denied.
  }
}

/** Actions behind the preview controls: opening the popup, retrying, toggling fullscreen and switching language. */
export function useLivePreviewActions(
  view: LivePreviewView,
  delivery: LivePreviewDelivery,
  url: string,
) {
  const { setFullscreen, fullscreen, locale, setLocale } = view;
  const {
    previewWindow,
    previewFrame,
    readyWindows,
    fullscreenTrigger,
    previewPanel,
    setStatus,
    setSavedUnavailable,
    setRetryKey,
  } = delivery;

  function openPreviewTab() {
    if (previewWindow.current) {
      readyWindows.current.delete(previewWindow.current);
    }

    previewWindow.current = window.open(url, "nextpress-preview");
  }

  function retryPreview() {
    const frame = previewFrame.current?.contentWindow;

    if (frame) {
      readyWindows.current.delete(frame);
    }

    setStatus("loading");
    setSavedUnavailable(false);
    setRetryKey((current) => current + 1);
  }

  function toggleFullscreen() {
    return toggleFullscreenMode({
      fullscreen,
      setFullscreen,
      fullscreenTrigger,
      previewPanel,
    });
  }

  function changeLocale(next: string) {
    if (next !== locale) {
      retryPreview();
      setLocale(next);
    }
  }

  return { openPreviewTab, retryPreview, toggleFullscreen, changeLocale };
}

export type LivePreviewActions = ReturnType<typeof useLivePreviewActions>;
