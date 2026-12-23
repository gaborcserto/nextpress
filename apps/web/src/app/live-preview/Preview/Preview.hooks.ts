import {
  LivePreviewMessageSchema,
  type LivePreviewSnapshot,
} from "@nextpress/shared/revisions";
import { useEffect, useState } from "react";

import {
  PREVIEW_SESSION_DURATION_MS,
  PREVIEW_READY_INTERVAL_MS,
} from "./Preview.constants";

import type { WebsiteTemplateId } from "@nextpress/shared";
import type { PublicHomepage } from "@nextpress/shared/api-contracts";

type DraftHomepage = {
  template: WebsiteTemplateId;
  homepage: PublicHomepage;
};

export function usePreviewSnapshot(adminOrigin: string) {
  const [kind, setKind] = useState<"pages" | "posts">("pages");
  const [snapshot, setSnapshot] = useState<LivePreviewSnapshot | null>(null);
  const [draftHomepage, setDraftHomepage] = useState<DraftHomepage | null>(
    null,
  );

  useEffect(() => {
    const session = window.location.hash.slice(1);
    const host =
      window.opener ?? (window.parent !== window ? window.parent : null);

    if (!adminOrigin || !host || !session) {
      return;
    }

    const expiresAt = Date.now() + PREVIEW_SESSION_DURATION_MS;

    function receivePreview(event: MessageEvent) {
      const message = previewMessage(event, {
        adminOrigin,
        host,
        session,
        expiresAt,
      });

      if (!message) {
        return;
      }

      window.clearInterval(readyInterval);
      setSnapshot(message.snapshot);
      setKind(message.kind);
      setDraftHomepage(
        message.homepage && message.homepageTemplate
          ? {
              template: message.homepageTemplate,
              homepage: message.homepage,
            }
          : null,
      );
    }

    window.addEventListener("message", receivePreview);

    const announceReady = () =>
      host.postMessage({ type: "nextpress:ready", session }, adminOrigin);
    const readyInterval = window.setInterval(
      announceReady,
      PREVIEW_READY_INTERVAL_MS,
    );
    announceReady();

    const timeout = window.setTimeout(
      () => setSnapshot(null),
      PREVIEW_SESSION_DURATION_MS,
    );

    return () => {
      window.removeEventListener("message", receivePreview);
      clearInterval(readyInterval);
      clearTimeout(timeout);
    };
  }, [adminOrigin]);

  return { kind, snapshot, draftHomepage };
}

// Accepts only the admin origin, the host window that opened this preview, the current session and an unexpired window.
function previewMessage(
  event: MessageEvent,
  expected: {
    adminOrigin: string;
    host: Window | MessagePort | ServiceWorker;
    session: string;
    expiresAt: number;
  },
) {
  if (
    event.origin !== expected.adminOrigin ||
    event.source !== expected.host ||
    Date.now() > expected.expiresAt
  ) {
    return null;
  }

  const parsed = LivePreviewMessageSchema.safeParse(event.data);

  if (!parsed.success || parsed.data.session !== expected.session) {
    return null;
  }

  return parsed.data;
}
