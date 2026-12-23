import { useEffect, useRef } from "react";

import type { useRouter } from "next/navigation";

import type { ContentPagination } from "./useContentList";

type PageOptions = {
  page: number;
  lastPage: number;
  correcting: boolean;
  valid: boolean;
  raw: string | undefined;
  hasPageParam: boolean;
  metadata: ContentPagination["metadata"];
  busy: boolean;
  query: string;
  pageHref: (nextPage: number) => string;
  router: ReturnType<typeof useRouter>;
};

// Keeps the page in the URL canonical and moves between pages one request at a time.
export function useContentPage({
  page,
  lastPage,
  correcting,
  valid,
  raw,
  hasPageParam,
  metadata,
  busy,
  query,
  pageHref,
  router,
}: PageOptions): ContentPagination {
  const navigatingTo = useRef<string | null>(null);

  useEffect(() => {
    navigatingTo.current = null;
  }, [query]);

  useEffect(() => {
    if (correcting) {
      router.replace(pageHref(lastPage), { scroll: false });
    } else if (hasPageParam && (!valid || raw !== String(page) || page === 1)) {
      router.replace(pageHref(page), { scroll: false });
    }
  }, [correcting, hasPageParam, lastPage, page, pageHref, raw, router, valid]);

  const onPageAction = (nextPage: number) => {
    if (
      busy ||
      correcting ||
      nextPage === page ||
      nextPage < 1 ||
      nextPage > lastPage
    ) {
      return;
    }

    if (navigatingTo.current !== null) {
      return;
    }

    const url = pageHref(nextPage);
    navigatingTo.current = url;
    router.push(url, { scroll: false });
  };

  return {
    page,
    metadata: correcting ? undefined : metadata,
    busy: busy || correcting,
    hasNextPage: Boolean(metadata && page < lastPage),
    onPageAction,
  };
}
