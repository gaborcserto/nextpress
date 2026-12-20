"use client";

import { useCallback } from "react";

import { PreviewMediaContext } from "@/components/public-content/ContentMediaImage";
import { UiText } from "@/lib/i18n/client";

import { usePreviewSnapshot } from "./Preview.hooks";
import {
  PreviewPageContent,
  type PreviewAppearance,
} from "./PreviewPageContent";
import { PreviewPost } from "./PreviewPost";
import { requestPreviewMedia } from "./request-preview-media";

import type { ImageVariantId } from "@nextpress/shared/media";

type PreviewProps = { adminOrigin: string; appearance: PreviewAppearance };

export function Preview({ adminOrigin, appearance }: PreviewProps) {
  const { kind, snapshot } = usePreviewSnapshot(adminOrigin);

  const loadMedia = useCallback(
    (
      id: string,
      signal: AbortSignal,
      original?: boolean,
      variant?: ImageVariantId,
    ) => requestPreviewMedia(adminOrigin, id, signal, original, variant),
    [adminOrigin],
  );

  if (!snapshot) {
    return (
      <p role="status">
        <UiText id="preview.waiting" />
      </p>
    );
  }

  return (
    <PreviewMediaContext.Provider value={loadMedia}>
      {kind === "pages" ? (
        <PreviewPageContent
          adminOrigin={adminOrigin}
          snapshot={snapshot}
          appearance={appearance}
        />
      ) : (
        <PreviewPost
          appearance={appearance}
          adminOrigin={adminOrigin}
          snapshot={snapshot}
        />
      )}
    </PreviewMediaContext.Provider>
  );
}
