"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { jsonFetcher } from "@/lib/api";

import {
  defaultFilterKeys,
  pageHref,
  readPageParam,
  requestParams,
} from "./content-list-url";
import { useContentPage } from "./use-content-page";
import { contentListQuery } from "./use-content-query";
import { useContentRequest } from "./use-content-request";

import type {
  ContentListSchema,
  ListPaginationSchema,
} from "@nextpress/shared/api-contracts";
import type { z } from "zod";

export type ContentListResponse = z.infer<typeof ContentListSchema>;
type ContentCounts = ContentListResponse["counts"];
type ListPagination = z.infer<typeof ListPaginationSchema>;
export type ContentListFetcher<Item> = (
  url: string,
) => Promise<ListPagination & { items: Item[] }>;
export type ContentListQuery = {
  values: URLSearchParams;
  onApplyAction: (filters: FormData) => void;
  onSortAction: (column: string) => void;
  onSortFieldAction: (column: string) => void;
};
export type ContentPagination = {
  page: number;
  metadata?: ListPagination & { counts?: ContentCounts };
  busy: boolean;
  hasNextPage: boolean;
  onPageAction: (page: number) => void;
};

type ContentListOptions<Item> = {
  fetcher?: ContentListFetcher<Item>;
  shouldRetryOnError?: (error: Error) => boolean;
  filterKeys?: readonly string[];
  defaults?: Record<string, string>;
};

// The list state lives in the URL: page, sort and filters. Changing any of them navigates,
// and the API request is derived from the same query.
export function useContentList<Item = ContentListResponse["items"][number]>(
  endpoint: string,
  options: ContentListOptions<Item> = {},
) {
  const {
    fetcher = jsonFetcher<ListPagination & { items: Item[] }>,
    shouldRetryOnError,
    filterKeys = defaultFilterKeys,
    defaults,
  } = options;
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const query = params.toString();
  const pageValues = params.getAll("page");
  const { raw, valid, page } = readPageParam(pageValues);
  const request = requestParams(page, params, filterKeys, defaults);
  const list = useContentRequest({
    endpoint,
    request,
    page,
    fetcher,
    shouldRetryOnError,
  });
  const pagination = useContentPage({
    page,
    lastPage: list.lastPage,
    correcting: list.correcting,
    valid,
    raw,
    hasPageParam: pageValues.length > 0,
    metadata: list.metadata,
    busy: list.busy,
    query,
    pageHref: (nextPage) => pageHref(pathname, query, nextPage),
    router,
  });

  return {
    query: contentListQuery({
      endpoint,
      pathname,
      query,
      params,
      request,
      filterKeys,
      router,
    }),
    items: list.items,
    error: list.error,
    isLoading: list.isLoading,
    mutate: list.mutate,
    pagination,
  };
}
