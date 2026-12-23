import {
  MediaFolderPageSchema,
  MediaFolderPathSchema,
  type MediaBrowse,
} from "@nextpress/shared/media";
import useSWR from "swr";

import { jsonFetcher } from "@/lib/api";

import { collectionParams, fetchCollection } from "./media-browser-model";

/** The assets and folders shown by the browser for one query, loaded through SWR. */
export function useMediaBrowserData({
  query,
  all,
  documents,
}: {
  query: MediaBrowse;
  all: boolean;
  documents: boolean;
}) {
  const { data, error, isLoading, mutate } = useSWR(
    `${documents ? "/api/documents" : "/api/media/library"}?${collectionParams(query, all)}`,
    fetchCollection,
    { shouldRetryOnError: false },
  );
  const folderParams = new URLSearchParams({ limit: "40" });

  if (query.folderId) {
    folderParams.set("parentId", query.folderId);
  }

  const {
    data: folderPage,
    error: foldersError,
    isLoading: foldersLoading,
    mutate: mutateFolders,
  } = useSWR(
    `/api/media/folders?${folderParams}`,
    async (url: string) =>
      MediaFolderPageSchema.parse(await jsonFetcher<unknown>(url)),
    { shouldRetryOnError: false },
  );
  const { data: folderPath } = useSWR(
    query.folderId ? `/api/media/folders/${query.folderId}` : null,
    async (url: string) =>
      MediaFolderPathSchema.parse(await jsonFetcher<unknown>(url)),
    { shouldRetryOnError: false },
  );

  return {
    data,
    error,
    isLoading,
    mutate,
    folderPage,
    foldersError,
    foldersLoading,
    mutateFolders,
    folderPath,
    currentFolder: folderPath?.at(-1),
    childFolders: folderPage?.items ?? [],
    hasFilters: Boolean(query.q || query.mime || query.page > 1),
  };
}

export type MediaBrowserData = ReturnType<typeof useMediaBrowserData>;
