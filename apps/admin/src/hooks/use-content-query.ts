import { filterHref, sortFieldHref, sortHref } from "./content-list-url";

import type { useRouter } from "next/navigation";

import type { ContentListQuery } from "./useContentList";

type QueryOptions = {
  endpoint: string;
  pathname: string;
  query: string;
  params: URLSearchParams;
  request: URLSearchParams;
  filterKeys: readonly string[];
  router: ReturnType<typeof useRouter>;
};

// Filter and sort controls navigate to a new URL; the list reloads from that URL.
export function contentListQuery({
  endpoint,
  pathname,
  query,
  params,
  request,
  filterKeys,
  router,
}: QueryOptions): ContentListQuery {
  return {
    values: request,
    onApplyAction(filters: FormData) {
      const url = filterHref(pathname, query, filters, filterKeys);

      if (url !== null) {
        router.push(url, { scroll: false });
      }
    },
    onSortAction: (column) =>
      router.push(sortHref({ pathname, query, params, endpoint, column }), {
        scroll: false,
      }),
    onSortFieldAction: (column) =>
      router.push(sortFieldHref(pathname, query, column), { scroll: false }),
  };
}
