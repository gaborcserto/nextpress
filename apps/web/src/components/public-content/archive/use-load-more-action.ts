import { useState, type RefObject } from "react";

import { loadedMessage } from "@/lib/i18n/messages";

import { fetchPostBatch } from "./load-more-batch";

import type { useLocale } from "@/lib/i18n/client";
import type { PreviewArchiveNavigation } from "@/templates/types";

import type { useArchiveBatches } from "./use-archive-batches";

type ActionOptions = {
  batches: ReturnType<typeof useArchiveBatches>;
  markEnhancementFailed: () => void;
  locale: ReturnType<typeof useLocale>;
  fallbackHref: string;
  pageSlug?: string;
  previewNavigation?: PreviewArchiveNavigation;
  loadError: string;
  buttonRef: RefObject<HTMLButtonElement | null>;
  navigationRef: RefObject<HTMLElement | null>;
};

// Requests the next batch and reports the outcome. The address moves with each batch, and focus
// is kept on a control that still exists.
export function useLoadMoreAction({
  batches,
  markEnhancementFailed,
  locale,
  fallbackHref,
  pageSlug,
  previewNavigation,
  loadError,
  buttonRef,
  navigationRef,
}: ActionOptions) {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function loadMore() {
    if (loading || !batches.canLoadMore) {
      return;
    }

    const startedWithButtonFocus = document.activeElement === buttonRef.current;
    const { nextPage, maxPage } = batches;

    setLoading(true);
    setError("");
    setMessage("");

    try {
      const batch = await fetchPostBatch(nextPage, {
        previewNavigation,
        pageSlug,
      });

      if (!batch) {
        markEnhancementFailed();

        return;
      }

      batches.append(batch);

      // When the list ends under the focused button, focus moves to the navigation instead of being lost.
      const ended = !batch.hasMore || nextPage >= maxPage;

      if (
        ended &&
        startedWithButtonFocus &&
        (document.activeElement === buttonRef.current ||
          document.activeElement === document.body)
      ) {
        navigationRef.current?.focus();
      }

      if (!previewNavigation) {
        window.history.pushState(null, "", fallbackHref);
      }

      setMessage(loadedMessage(locale, batch.posts.length, nextPage));
    } catch {
      setError(loadError);
    } finally {
      setLoading(false);
    }
  }

  return { loading, message, error, loadMore };
}
