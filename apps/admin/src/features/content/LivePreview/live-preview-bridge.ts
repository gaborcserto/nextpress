import {
  LivePreviewMessageSchema,
  LivePreviewReadySchema,
  PreviewMediaRequestSchema,
} from "@nextpress/shared/revisions";

import {
  loadPreviewMedia,
  homepageMediaIds,
  homepageMediaVariants,
  previewMediaIds,
  previewMediaVariants,
} from "@/features/media/preview-media";

import type { WebsiteTemplateId } from "@nextpress/shared";
import type { PublicHomepage } from "@nextpress/shared/api-contracts";

import type { PreviewSnapshot } from "./live-preview-snapshot";

export type HomepageDraft = {
  template: WebsiteTemplateId;
  homepage: PublicHomepage;
};

type PreviewMediaRequest = ReturnType<typeof PreviewMediaRequestSchema.parse>;

/** Refs and callbacks the bridge reads on every message, so it always sends what is on screen. */
type BridgeConfig = {
  origin: string;
  session: string;
  kind: "pages" | "posts";
  snapshot: { current: PreviewSnapshot | null };
  homepage: { current: HomepageDraft | null };
  readyWindows: WeakSet<Window>;
  frame: { current: HTMLIFrameElement | null };
  popup: { current: Window | null };
  onReady: () => void;
  onExpired: () => void;
  onTimeout: () => void;
};

/** Per-session delivery state: what each window has received and the media it has asked for. */
type BridgeState = {
  expiresAt: number;
  sent: Map<Window, string>;
  media: Map<Window, Set<string>>;
  variants: Map<Window, Set<string>>;
  pending: Map<string, Promise<ArrayBuffer | null>>;
  abort: AbortController;
  queue: { current: Promise<void> };
};

type Bridge = BridgeConfig & BridgeState;

/** Sends the current snapshot to a window that has announced it is ready, skipping unchanged content. */
function sendPreview(bridge: Bridge, target: Window | null) {
  if (
    !target ||
    !bridge.readyWindows.has(target) ||
    !bridge.snapshot.current ||
    Date.now() > bridge.expiresAt
  ) {
    return;
  }

  const message = LivePreviewMessageSchema.safeParse({
    type: "nextpress:preview",
    kind: bridge.kind,
    session: bridge.session,
    snapshot: bridge.snapshot.current,
    ...(bridge.homepage.current
      ? {
          homepageTemplate: bridge.homepage.current.template,
          homepage: bridge.homepage.current.homepage,
        }
      : {}),
  });

  if (!message.success) {
    return;
  }

  const serialized = JSON.stringify(message.data);

  if (bridge.sent.get(target) === serialized) {
    return;
  }

  target.postMessage(message.data, bridge.origin);
  bridge.sent.set(target, serialized);
  const { homepage } = message.data;
  bridge.media.set(
    target,
    new Set([
      ...previewMediaIds(message.data.snapshot),
      ...homepageMediaIds(homepage),
    ]),
  );
  bridge.variants.set(
    target,
    new Set([
      ...previewMediaVariants(message.data.snapshot),
      ...homepageMediaVariants(homepage),
    ]),
  );
}

/** Answers a media request for media the window was sent, queuing loads so only a few run at once. */
function respondToMedia(
  bridge: Bridge,
  target: Window,
  media: PreviewMediaRequest,
) {
  const { id, original = false, variant } = media;

  if (!bridge.media.get(target)?.has(id)) {
    return;
  }

  if (
    variant &&
    (original || !bridge.variants.get(target)?.has(`${id}:${variant}`))
  ) {
    return;
  }

  const key = original ? `${id}:original` : `${id}:${variant ?? "thumbnail"}`;
  let request = bridge.pending.get(key);

  if (!request && bridge.pending.size < 48) {
    request = bridge.queue.current
      .then(() => loadPreviewMedia(id, bridge.abort.signal, original, variant))
      .finally(() => bridge.pending.delete(key));
    bridge.pending.set(key, request);
    bridge.queue.current = request.then(() => undefined);
  }

  void (request ?? Promise.resolve(null)).then((bytes) => {
    if (
      !bridge.abort.signal.aborted &&
      Date.now() <= bridge.expiresAt &&
      bridge.media.get(target)?.has(id) &&
      (!variant || bridge.variants.get(target)?.has(`${id}:${variant}`))
    ) {
      target.postMessage(
        { ...media, type: "nextpress:media-response", bytes },
        bridge.origin,
      );
    }
  });
}

/** Handles a message from the preview frame or popup: a media request, or the ready announcement. */
function receiveMessage(bridge: Bridge, event: MessageEvent) {
  if (
    event.origin !== bridge.origin ||
    (event.source !== bridge.frame.current?.contentWindow &&
      event.source !== bridge.popup.current)
  ) {
    return;
  }

  const target =
    event.source === bridge.popup.current
      ? bridge.popup.current
      : bridge.frame.current?.contentWindow;

  const media = PreviewMediaRequestSchema.safeParse(event.data);

  if (
    media.success &&
    media.data.session === bridge.session &&
    target &&
    Date.now() <= bridge.expiresAt
  ) {
    respondToMedia(bridge, target, media.data);

    return;
  }

  const ready = LivePreviewReadySchema.safeParse(event.data);

  if (!ready.success || ready.data.session !== bridge.session) {
    return;
  }

  if (target) {
    bridge.readyWindows.add(target);
    bridge.sent.delete(target);
  }

  sendPreview(bridge, target ?? null);
  bridge.onReady();
}

/** Starts the preview delivery for one open preview; the returned cleanup stops it. */
const previewWindowMs = 15 * 60_000;

/** Starts the preview delivery for one open preview; the returned cleanup stops it. */
export function startPreviewBridge(config: BridgeConfig) {
  const bridge: Bridge = {
    ...config,
    expiresAt: Date.now() + previewWindowMs,
    sent: new Map(),
    media: new Map(),
    variants: new Map(),
    pending: new Map(),
    abort: new AbortController(),
    queue: { current: Promise.resolve() },
  };

  const onMessage = (event: MessageEvent) => receiveMessage(bridge, event);

  window.addEventListener("message", onMessage);

  const interval = window.setInterval(() => {
    if (Date.now() > bridge.expiresAt) {
      bridge.onExpired();

      return;
    }

    sendPreview(bridge, bridge.frame.current?.contentWindow ?? null);

    if (bridge.popup.current && !bridge.popup.current.closed) {
      sendPreview(bridge, bridge.popup.current);
    }
  }, 400);

  const timeout = window.setTimeout(bridge.onTimeout, 15000);

  return () => {
    window.removeEventListener("message", onMessage);
    bridge.abort.abort();
    clearInterval(interval);
    clearTimeout(timeout);
  };
}
