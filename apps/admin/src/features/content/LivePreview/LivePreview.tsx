"use client";

import {
  LivePreviewMessageSchema,
  LivePreviewReadySchema,
  PreviewMediaRequestSchema,
  RevisionListSchema,
  type LivePreviewSnapshot,
} from "@nextpress/shared/revisions";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  FaCompress,
  FaExpand,
  FaEye,
  FaEyeSlash,
  FaExternalLinkAlt,
} from "react-icons/fa";

import {
  loadPreviewMedia,
  previewMediaIds,
  previewMediaVariants,
} from "@/features/media/preview-media";
import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminButton, AdminIconButton } from "@/ui/primitives";
import { Select } from "@/ui/primitives/Select";
import { Toggle } from "@/ui/primitives/Toggle";
import { Tooltip } from "@/ui/primitives/Tooltip/Tooltip";

import styles from "./LivePreview.module.css";
import { slateToString, type SlateLike } from "../editor/editor";

import type { WebsiteTemplateId } from "@nextpress/shared";
import type { PublicHomepage } from "@nextpress/shared/api-contracts";
import type { ContentLayout } from "@nextpress/shared/content";
import type { EditorImage } from "@nextpress/shared/media";
import type { PageDocument } from "@nextpress/shared/page-document";

const origin = process.env.NEXT_PUBLIC_PREVIEW_ORIGIN;

type PreviewStatus = "loading" | "unavailable" | "expired" | "ready";
type FrontendAvailability = "checking" | "available" | "unavailable";

const availabilityCheckInterval = 30_000;

type PreviewSnapshot = LivePreviewSnapshot;
type PreviewValues = {
  type?: ContentLayout;
  publishedAt?: string | null;
  title: string;
  slug: string;
  content?: SlateLike;
  excerpt?: SlateLike;
  listingTag?: { slug: string } | null;
  tags?: { slug: string; name: string }[];
  cover?: EditorImage | null;
  gallery?: EditorImage[];
  pageDocument?: PageDocument | null;
};
type HomepageDraft = { template: WebsiteTemplateId; homepage: PublicHomepage };

type LivePreviewProps = {
  children?: ReactNode;
  renderHeader?: (previewAction: ReactNode) => ReactNode;
  kind?: "pages" | "posts";
  id?: string;
  savedContent?: { title: string; slug: string };
  values?: PreviewValues;
  snapshot?: PreviewSnapshot;
  privateSnapshot?: PreviewSnapshot;
  /** Home page only: the unsaved composition resolved for the template the public site uses. */
  homepageDraft?: HomepageDraft | null;
};

export default function LivePreview({
  children,
  renderHeader,
  kind = "pages",
  id,
  values,
  snapshot,
  privateSnapshot,
  savedContent,
  homepageDraft = null,
}: LivePreviewProps) {
  const text = useTranslations("preview");
  const tooltipId = useId();

  const [open, setOpen] = useState(Boolean(snapshot));
  const [frontendAvailability, setFrontendAvailability] =
    useState<FrontendAvailability>(origin ? "checking" : "unavailable");
  const [mobilePreview, setMobilePreview] = useState(Boolean(snapshot));
  const [fullscreen, setFullscreen] = useState(false);
  const [width, setWidth] = useState("100%");
  const [locale, setLocale] = useState("en");
  const [legacySaved, setLegacySaved] = useState<{
    snapshot: PreviewSnapshot;
    id: string;
    source: LivePreviewProps["savedContent"];
  } | null>(null);
  const saved =
    privateSnapshot ??
    snapshot ??
    (legacySaved?.id === id && legacySaved?.source === savedContent
      ? (legacySaved?.snapshot ?? null)
      : null);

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
  const url = origin
    ? `${origin}/live-preview?locale=${locale}#${session}`
    : "";

  const previewUnavailable = status === "unavailable";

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
        const response = await fetch("/api/frontend-availability", {
          cache: "no-store",
        });

        const availability: unknown = await response.json();

        if (
          !response.ok ||
          typeof availability !== "object" ||
          availability === null ||
          !("available" in availability) ||
          availability.available !== true
        ) {
          throw new Error("Public frontend unavailable");
        }

        if (active) {
          setFrontendAvailability("available");
        }
      } catch {
        if (active) {
          setFrontendAvailability("unavailable");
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
  }, []);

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
  }, [fullscreen]);

  const currentSnapshot = useRef<PreviewSnapshot | null>(null);
  const currentHomepageDraft = useRef<HomepageDraft | null>(homepageDraft);

  useEffect(() => {
    currentHomepageDraft.current = homepageDraft;
  }, [homepageDraft]);

  useEffect(() => {
    const debounce = window.setTimeout(() => {
      if (live && values) {
        currentSnapshot.current = {
          title: values.title,
          publishedAt: values.publishedAt,
          slug: values.slug,
          content: slateToString(values.content),
          excerpt: slateToString(values.excerpt),
          layout: values.type ?? saved?.layout ?? "STANDARD",
          pageDocument: values.pageDocument
            ? JSON.stringify(values.pageDocument)
            : (saved?.pageDocument ?? null),
          cover: values.cover === undefined ? saved?.cover : values.cover,
          // The preview needs the GIF flag to request the animated original.
          gallery: values.gallery?.flatMap(
            ({ id, url, mime, alt, width, height, caption, variants }) =>
              url === `/media/${id}`
                ? [
                    {
                      id,
                      url,
                      alt,
                      width,
                      height,
                      caption,
                      variants,
                      ...(mime === "image/gif" ? { gif: true as const } : {}),
                    },
                  ]
                : [],
          ),
          listingTagSlug: values.listingTag?.slug ?? null,
          // Tags come from the editor so unsaved selections appear at once; the author
          // does not change while editing and is taken from the saved revision.
          taxonomies: values.tags
            ? values.tags.map(({ slug, name }) => ({
                type: "TAG" as const,
                slug,
                name,
              }))
            : saved?.taxonomies,
          author: saved?.author ?? null,
        };
      } else {
        currentSnapshot.current = saved;
      }
    }, 250);

    return () => clearTimeout(debounce);
  }, [live, values, saved]);

  useEffect(() => {
    if (!open || !id || snapshot || privateSnapshot) {
      return;
    }

    const abort = new AbortController();

    void fetch(`/api/pages/${id}/revisions`, {
      cache: "no-store",
      signal: abort.signal,
    })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error("Unable to load saved preview");
        }

        const data = RevisionListSchema.parse(await response.json());

        if (abort.signal.aborted) {
          return;
        }

        setLegacySaved({ snapshot: data.current, id, source: savedContent });
        setSavedUnavailable(false);
      })
      .catch(() => {
        if (!abort.signal.aborted) {
          setSavedUnavailable(true);
        }
      });

    return () => abort.abort();
  }, [open, id, snapshot, savedContent, privateSnapshot, retryKey]);

  useEffect(() => {
    if (!open || !origin) {
      return;
    }

    const previewOrigin = origin;
    const expiresAt = Date.now() + 15 * 60_000;
    const lastSentMessages = new Map<Window, string>();
    const lastSentMedia = new Map<Window, Set<string>>();
    const lastSentVariants = new Map<Window, Set<string>>();
    const pending = new Map<string, Promise<ArrayBuffer | null>>();
    const abortMedia = new AbortController();
    let mediaQueue = Promise.resolve();

    function sendPreview(target: Window | null) {
      if (
        !target ||
        !readyWindows.current.has(target) ||
        !currentSnapshot.current ||
        Date.now() > expiresAt
      ) {
        return;
      }

      const message = LivePreviewMessageSchema.safeParse({
        type: "nextpress:preview",
        kind,
        session,
        snapshot: currentSnapshot.current,
        ...(currentHomepageDraft.current
          ? {
              homepageTemplate: currentHomepageDraft.current.template,
              homepage: currentHomepageDraft.current.homepage,
            }
          : {}),
      });

      if (!message.success) {
        return;
      }

      const serialized = JSON.stringify(message.data);

      if (lastSentMessages.get(target) === serialized) {
        return;
      }

      target.postMessage(message.data, previewOrigin);
      lastSentMessages.set(target, serialized);
      lastSentMedia.set(target, previewMediaIds(message.data.snapshot));
      lastSentVariants.set(target, previewMediaVariants(message.data.snapshot));
    }

    function receivePreviewReady(event: MessageEvent) {
      if (
        event.origin !== origin ||
        (event.source !== previewFrame.current?.contentWindow &&
          event.source !== previewWindow.current)
      ) {
        return;
      }

      const target =
        event.source === previewWindow.current
          ? previewWindow.current
          : previewFrame.current?.contentWindow;

      const media = PreviewMediaRequestSchema.safeParse(event.data);

      if (
        media.success &&
        media.data.session === session &&
        target &&
        Date.now() <= expiresAt
      ) {
        const { id, original = false, variant } = media.data;

        if (!lastSentMedia.get(target)?.has(id)) {
          return;
        }

        if (
          variant &&
          (original || !lastSentVariants.get(target)?.has(`${id}:${variant}`))
        ) {
          return;
        }

        const key = original
          ? `${id}:original`
          : `${id}:${variant ?? "thumbnail"}`;

        let request = pending.get(key);

        if (!request && pending.size < 48) {
          request = mediaQueue
            .then(() =>
              loadPreviewMedia(id, abortMedia.signal, original, variant),
            )
            .finally(() => pending.delete(key));
          pending.set(key, request);
          mediaQueue = request.then(() => undefined);
        }

        void (request ?? Promise.resolve(null)).then((bytes) => {
          if (
            !abortMedia.signal.aborted &&
            Date.now() <= expiresAt &&
            lastSentMedia.get(target)?.has(id) &&
            (!variant || lastSentVariants.get(target)?.has(`${id}:${variant}`))
          ) {
            target.postMessage(
              { ...media.data, type: "nextpress:media-response", bytes },
              previewOrigin,
            );
          }
        });

        return;
      }

      const ready = LivePreviewReadySchema.safeParse(event.data);

      if (!ready.success || ready.data.session !== session) {
        return;
      }

      if (target) {
        readyWindows.current.add(target);
        lastSentMessages.delete(target);
      }

      sendPreview(target ?? null);
      setStatus("ready");
    }

    window.addEventListener("message", receivePreviewReady);

    const interval = window.setInterval(() => {
      if (Date.now() > expiresAt) {
        setStatus("expired");

        return;
      }

      sendPreview(previewFrame.current?.contentWindow ?? null);

      if (previewWindow.current && !previewWindow.current.closed) {
        sendPreview(previewWindow.current);
      }
    }, 400);

    const timeout = window.setTimeout(
      () =>
        setStatus((previous) =>
          previous === "loading" ? "unavailable" : previous,
        ),
      15000,
    );

    return () => {
      window.removeEventListener("message", receivePreviewReady);
      abortMedia.abort();
      clearInterval(interval);
      clearTimeout(timeout);
    };
  }, [open, session, kind, locale, retryKey]);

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

  async function toggleFullscreen() {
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

  const previewAction = (
    <AdminButton
      type="button"
      variant="ghost"
      aria-expanded={open}
      onClick={() => {
        if (!open) {
          setStatus("loading");
          setSavedUnavailable(false);
          setLegacySaved(null);
        }

        setOpen(!open);
        setMobilePreview(!open);
      }}
    >
      {open ? <FaEyeSlash aria-hidden="true" /> : <FaEye aria-hidden="true" />}
      {open ? text("close") : text("title")}
    </AdminButton>
  );

  return (
    <>
      {renderHeader
        ? renderHeader(
            frontendAvailability === "available" ? previewAction : null,
          )
        : frontendAvailability === "available"
          ? previewAction
          : null}
      <div
        className={open && children ? styles.split : undefined}
        data-preview={open && mobilePreview}
      >
        <div className={styles.editor}>{children}</div>
        {open && frontendAvailability === "available" && (
          <section
            ref={previewPanel}
            className={`${styles.preview} ${fullscreen ? styles.fullscreen : ""}`}
            aria-label={text("title")}
            aria-modal={fullscreen ? true : undefined}
            role={fullscreen ? "dialog" : undefined}
            aria-labelledby="live-preview-heading"
          >
            <header className={styles.previewHeader}>
              <h2 id="live-preview-heading">{text("title")}</h2>
              <div className={styles.previewHeaderActions}>
                {origin && (
                  <Tooltip id={`${tooltipId}-new-tab`} content={text("newTab")}>
                    <AdminIconButton
                      icon={FaExternalLinkAlt}
                      variant="ghost"
                      size="sm"
                      aria-label={text("newTab")}
                      onClick={openPreviewTab}
                    />
                  </Tooltip>
                )}
                <Tooltip
                  id={`${tooltipId}-fullscreen`}
                  content={
                    fullscreen ? text("exitFullscreen") : text("fullscreen")
                  }
                >
                  <AdminIconButton
                    ref={fullscreenTrigger}
                    variant="ghost"
                    size="sm"
                    icon={fullscreen ? FaCompress : FaExpand}
                    aria-label={
                      fullscreen ? text("exitFullscreen") : text("fullscreen")
                    }
                    onClick={() => void toggleFullscreen()}
                  />
                </Tooltip>
              </div>
            </header>
            <div className={styles.previewControls}>
              {children && (
                <AdminButton
                  type="button"
                  variant="ghost"
                  className="min-[75rem]:hidden"
                  onClick={() => setMobilePreview(!mobilePreview)}
                >
                  {mobilePreview ? text("showEditor") : text("showPreview")}
                </AdminButton>
              )}
              <Select
                label={text("viewport")}
                value={width}
                options={[
                  { value: "100%", label: text("desktop") },
                  { value: "768px", label: text("tablet") },
                  { value: "375px", label: text("mobile") },
                ]}
                onChangeAction={setWidth}
              />
              <Select
                label={text("language")}
                value={locale}
                options={[
                  { value: "en", label: "English" },
                  { value: "hu", label: "Magyar" },
                ]}
                onChangeAction={(next) => {
                  if (next !== locale) {
                    retryPreview();
                    setLocale(next);
                  }
                }}
              />
              {values && (
                <Toggle
                  inlineLabel={text("live")}
                  checked={live}
                  disabled={!saved}
                  onChangeAction={setLive}
                />
              )}
            </div>
            {savedUnavailable && <p role="status">{text("savedError")}</p>}
            <p role="status" aria-live="polite">
              {origin
                ? status === "ready"
                  ? ""
                  : text(status)
                : text("missingOrigin")}
            </p>
            {previewUnavailable && (
              <AdminButton type="button" variant="ghost" onClick={retryPreview}>
                {text("retry")}
              </AdminButton>
            )}
            {origin && !previewUnavailable && (!values || live || saved) && (
              <iframe
                key={retryKey}
                ref={previewFrame}
                src={url}
                title={text("frame")}
                className={styles.previewFrame}
                style={{ width }}
              />
            )}
          </section>
        )}
      </div>
    </>
  );
}
