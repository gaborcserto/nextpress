import { LoadMoreControl } from "./LoadMoreControl";
import { PostArchivePagination } from "./PostArchivePagination";

import type { RefObject } from "react";

import type { PreviewArchiveNavigation } from "@/templates/types";

// The pager under the cards: the previous link plus the load-more control, when there is anything to page through.
export function LoadMorePager({
  navigationRef,
  basePath,
  page,
  previewNavigation,
  control,
}: {
  navigationRef: RefObject<HTMLElement | null>;
  basePath: string;
  page: number;
  previewNavigation?: PreviewArchiveNavigation;
  control: Omit<
    Parameters<typeof LoadMoreControl>[0],
    "basePath" | "previewNavigation"
  >;
}) {
  return (
    <PostArchivePagination
      navRef={navigationRef}
      tabIndex={-1}
      basePath={basePath}
      page={page}
      previewNavigation={previewNavigation}
    >
      <LoadMoreControl
        {...control}
        basePath={basePath}
        previewNavigation={previewNavigation}
      />
    </PostArchivePagination>
  );
}
