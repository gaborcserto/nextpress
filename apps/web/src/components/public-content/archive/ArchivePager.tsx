import { ArchivePageLink } from "@/components/public-content/archive/ArchivePageLink";
import { PostArchivePagination } from "@/components/public-content/archive/PostArchivePagination";
import { getMaxPostsPage } from "@/lib/content/post-archive";

import type { PreviewArchiveNavigation } from "@/templates/types";

type ArchivePagerProps = {
  className: string;
  basePath: string;
  page: number;
  totalPages: number | undefined;
  hasMore: boolean;
  postsPerPage: number;
  previewNavigation?: PreviewArchiveNavigation;
};

// Numbered pages when the total is known; otherwise a next link while more stories remain.
export function ArchivePager({
  className,
  basePath,
  page,
  totalPages,
  hasMore,
  postsPerPage,
  previewNavigation,
}: ArchivePagerProps) {
  return (
    <div className={className}>
      <PostArchivePagination
        basePath={basePath}
        page={page}
        totalPages={totalPages}
        previewNavigation={previewNavigation}
      >
        {totalPages === undefined &&
        hasMore &&
        page < getMaxPostsPage(postsPerPage) ? (
          <ArchivePageLink
            basePath={basePath}
            page={page + 1}
            label="pagination.next"
            previewNavigation={previewNavigation}
          />
        ) : (
          <span aria-hidden="true" />
        )}
      </PostArchivePagination>
    </div>
  );
}
