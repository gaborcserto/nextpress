import { archivePageItems } from "@/lib/content/post-archive";
import { LocaleLink, UiNav, UiText } from "@/lib/i18n/client";

import styles from "./archive-navigation.module.css";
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
  if (totalPages !== undefined && totalPages > 1) {
    return (
      <UiNav
        ref={navRef}
        tabIndex={tabIndex}
        className={styles.archiveNavigation}
        label="accessibility.postArchivePages"
      >
        {page > 1 ? (
          <ArchivePageLink
            basePath={basePath}
            page={page - 1}
            label="pagination.previous"
            previewNavigation={previewNavigation}
          />
        ) : (
          <span aria-hidden="true" />
        )}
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
      </UiNav>
    );
  }

  return (
    <UiNav
      ref={navRef}
      tabIndex={tabIndex}
      className={styles.archiveNavigation}
      label="accessibility.postArchivePages"
    >
      {page > 1 ? (
        <ArchivePageLink
          basePath={basePath}
          page={page - 1}
          label="pagination.previous"
          previewNavigation={previewNavigation}
        />
      ) : (
        <span aria-hidden="true" />
      )}
      <p>
        <UiText id="pagination.page" /> <span aria-current="page">{page}</span>
      </p>
      {children}
    </UiNav>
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
