import { EditorialArrow } from "@/components/public-ui/EditorialArrow";

import styles from "./archive-navigation.module.css";
import { ArchivePageLink } from "./ArchivePageLink";

import type { RefObject } from "react";

import type { PreviewArchiveNavigation } from "@/templates/types";

// The next-page control: a plain link before hydration, a button that loads the batch after it.
export function LoadMoreControl({
  canLoadMore,
  enhanced,
  loading,
  nextPage,
  basePath,
  previewNavigation,
  buttonRef,
  onLoad,
  text,
}: {
  canLoadMore: boolean;
  enhanced: boolean;
  loading: boolean;
  nextPage: number;
  basePath: string;
  previewNavigation?: PreviewArchiveNavigation;
  buttonRef: RefObject<HTMLButtonElement | null>;
  onLoad: () => void;
  text: { "posts.loading": string; "posts.loadMore": string };
}) {
  if (!canLoadMore) {
    return <span aria-hidden="true" />;
  }

  if (!enhanced) {
    return (
      <ArchivePageLink
        basePath={basePath}
        page={nextPage}
        label="pagination.next"
        previewNavigation={previewNavigation}
      />
    );
  }

  return (
    <button
      className={styles.loadMoreAction}
      ref={buttonRef}
      type="button"
      disabled={loading}
      aria-busy={loading}
      onClick={onLoad}
    >
      {loading ? text["posts.loading"] : text["posts.loadMore"]}
      <EditorialArrow />
    </button>
  );
}
