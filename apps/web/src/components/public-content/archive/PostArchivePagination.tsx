import { archivePageItems } from "@/lib/content/post-archive";
import { LocaleLink, UiText } from "@/lib/i18n/client";

import styles from "./archive-navigation.module.css";
import { ArchiveNavigation } from "./ArchiveNavigation";
import { ArchivePageLink } from "./ArchivePageLink";

import type { ReactNode, Ref } from "react";

import type { PreviewArchiveNavigation } from "@/templates/types";

/**
 * Archive navigation. With an exact page count it shows numbered pages, marking the current page
 * with aria-current; without one it keeps the previous and next links that do not need a total.
 */
export function PostArchivePagination({
  basePath,
  page,
  totalPages,
  previewNavigation,
  children,
  navRef,
  tabIndex,
}: {
  basePath: string;
  page: number;
  totalPages?: number;
  previewNavigation?: PreviewArchiveNavigation;
  children?: ReactNode;
  navRef?: Ref<HTMLElement>;
  tabIndex?: number;
}) {
  const navigation = { navRef, tabIndex };

  if (totalPages !== undefined && totalPages > 1) {
    return (
      <ArchiveNavigation {...navigation}>
        <PreviousLink
          basePath={basePath}
          page={page}
          previewNavigation={previewNavigation}
        />
        <ArchiveNumberedPages
          basePath={basePath}
          page={page}
          totalPages={totalPages}
          previewNavigation={previewNavigation}
        />
      </ArchiveNavigation>
    );
  }

  return (
    <ArchiveNavigation {...navigation}>
      <PreviousLink
        basePath={basePath}
        page={page}
        previewNavigation={previewNavigation}
      />
      <p>
        <UiText id="pagination.page" /> <span aria-current="page">{page}</span>
      </p>
      {children}
    </ArchiveNavigation>
  );
}

// Numbered pages with the current one marked, and the next link when more pages remain.
function ArchiveNumberedPages({
  basePath,
  page,
  totalPages,
  previewNavigation,
}: {
  basePath: string;
  page: number;
  totalPages: number;
  previewNavigation?: PreviewArchiveNavigation;
}) {
  return (
    <>
      <ol className={styles.pageNumbers}>
        {archivePageItems(page, totalPages).map((item, index) =>
          item === "gap" ? (
            <li key={`gap-${index}`} aria-hidden="true">
              …
            </li>
          ) : (
            <li key={item}>
              <ArchiveNumber
                basePath={basePath}
                page={item}
                current={item === page}
                previewNavigation={previewNavigation}
              />
            </li>
          ),
        )}
      </ol>
      {page < totalPages ? (
        <ArchivePageLink
          basePath={basePath}
          page={page + 1}
          label="pagination.next"
          previewNavigation={previewNavigation}
        />
      ) : (
        <span aria-hidden="true" />
      )}
    </>
  );
}

function PreviousLink({
  basePath,
  page,
  previewNavigation,
}: {
  basePath: string;
  page: number;
  previewNavigation?: PreviewArchiveNavigation;
}) {
  return page > 1 ? (
    <ArchivePageLink
      basePath={basePath}
      page={page - 1}
      label="pagination.previous"
      previewNavigation={previewNavigation}
    />
  ) : (
    <span aria-hidden="true" />
  );
}

function ArchiveNumber({
  basePath,
  page,
  current,
  previewNavigation,
}: {
  basePath: string;
  page: number;
  current: boolean;
  previewNavigation?: PreviewArchiveNavigation;
}) {
  const content = (
    <>
      <span className="visually-hidden">
        <UiText id="pagination.page" />{" "}
      </span>
      {page}
    </>
  );

  if (current) {
    return <span aria-current="page">{content}</span>;
  }

  if (previewNavigation) {
    return (
      <button type="button" onClick={() => previewNavigation.changePage(page)}>
        {content}
      </button>
    );
  }

  return (
    <LocaleLink href={page === 1 ? basePath : `${basePath}?page=${page}`}>
      {content}
    </LocaleLink>
  );
}
