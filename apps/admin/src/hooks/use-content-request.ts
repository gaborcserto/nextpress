import { useSWRConfig, default as useSWR } from "swr";

import { listPosition } from "./content-list-url";

import type { ContentListFetcher } from "./useContentList";

type RequestOptions<Item> = {
  endpoint: string;
  request: URLSearchParams;
  page: number;
  fetcher: ContentListFetcher<Item>;
  shouldRetryOnError?: (error: Error) => boolean;
};

// The SWR request for one list state, plus where that state stands against the page count.
export function useContentRequest<Item>({
  endpoint,
  request,
  page,
  fetcher,
  shouldRetryOnError,
}: RequestOptions<Item>) {
  const { cache } = useSWRConfig();
  const key = endpoint + "?" + request;
  const swr = useSWR(key, fetcher, {
    keepPreviousData: true,
    ...(shouldRetryOnError && { shouldRetryOnError }),
  });
  const position = listPosition({
    data: swr.data,
    error: swr.error,
    cached: Boolean(cache.get(key)?.data),
    loading: swr.isLoading,
    page,
  });

  return {
    ...swr,
    ...position,
    busy: swr.isLoading || swr.isValidating,
    // While correcting the page, the previous page is not shown under the new address.
    items: position.correcting ? [] : (swr.data?.items ?? []),
    isLoading: swr.isLoading || position.correcting,
  };
}
