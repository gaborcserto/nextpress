"use client";

import {
  MediaFolderPageSchema,
  MediaFolderPathSchema,
} from "@nextpress/shared/media";
import { useState } from "react";
import { FaFolder } from "react-icons/fa";
import useSWR from "swr";

import { jsonFetcher } from "@/lib/api";
import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminButton } from "@/ui/primitives";

type Props = {
  initialFolderId: string | null;
  onSelect: (id: string | null) => void;
  excludedFolderId?: string;
};

export function FolderDestination({
  initialFolderId,
  onSelect,
  excludedFolderId,
}: Props) {
  const text = useTranslations("media");
  const [folderId, setFolderId] = useState(initialFolderId);
  const [selectedFolderId, setSelectedFolderId] = useState(initialFolderId);
  const params = new URLSearchParams({ limit: "40" });

  if (folderId) {
    params.set("parentId", folderId);
  }

  const {
    data: folders,
    error: foldersError,
    isLoading,
    mutate: mutateFolders,
  } = useSWR(
    `/api/media/folders?${params}`,
    async (url: string) => MediaFolderPageSchema.parse(await jsonFetcher(url)),
    { shouldRetryOnError: false },
  );
  const { data: path, error: pathError } = useSWR(
    folderId ? `/api/media/folders/${folderId}` : null,
    async (url: string) => MediaFolderPathSchema.parse(await jsonFetcher(url)),
    { shouldRetryOnError: false },
  );
  const breadcrumbPath = path ?? [];
  const excluded = breadcrumbPath.some(({ id }) => id === excludedFolderId);

  return (
    <div className="grid gap-3">
      <nav aria-label={text("folderDestination")}>
        <ol className="flex flex-wrap items-center gap-2 text-sm">
          <li>
            <button type="button" onClick={() => setFolderId(null)}>
              {text("rootFolder")}
            </button>
          </li>
          {breadcrumbPath.map(({ id, name }, index) => (
            <li key={id}>
              <span aria-hidden="true"> / </span>
              {index === breadcrumbPath.length - 1 ? (
                <span aria-current="page">{name}</span>
              ) : (
                <button type="button" onClick={() => setFolderId(id)}>
                  {name}
                </button>
              )}
            </li>
          ))}
        </ol>
      </nav>
      {(folders?.items.some(({ id }) => id !== excludedFolderId) ?? false) && (
        <ul className="flex flex-wrap gap-2" aria-label={text("folders")}>
          {(folders?.items ?? [])
            .filter(({ id }) => id !== excludedFolderId)
            .map(({ id, name }) => (
              <li key={id}>
                <button
                  type="button"
                  className="inline-flex items-center gap-2 rounded-md border border-(--surface-border) px-3 py-2 text-sm hover:bg-(--surface-subtle) focus-visible:outline-2 focus-visible:outline-(--focus-color)"
                  onClick={() => setFolderId(id)}
                >
                  <FaFolder aria-hidden="true" />
                  {name}
                </button>
              </li>
            ))}
        </ul>
      )}
      {isLoading && <p role="status">{text("loading")}</p>}
      {(foldersError || pathError) && (
        <p role="alert">{text("folderOperationError")}</p>
      )}
      {folders?.nextCursor && (
        <AdminButton
          type="button"
          variant="outline"
          onClick={async () => {
            const nextParams = new URLSearchParams({ limit: "40" });

            if (folders.nextCursor) {
              nextParams.set("cursor", folders.nextCursor);
            }

            if (folderId) {
              nextParams.set("parentId", folderId);
            }

            const next = MediaFolderPageSchema.parse(
              await jsonFetcher(`/api/media/folders?${nextParams}`),
            );
            await mutateFolders(
              {
                items: [...folders.items, ...next.items],
                nextCursor: next.nextCursor,
              },
              { revalidate: false },
            );
          }}
        >
          {text("loadMore")}
        </AdminButton>
      )}
      <AdminButton
        type="button"
        disabled={excluded}
        aria-pressed={!excluded && selectedFolderId === folderId}
        onClick={() => {
          setSelectedFolderId(folderId);
          onSelect(folderId);
        }}
      >
        {selectedFolderId === folderId
          ? text("folderSelected")
          : text("chooseFolder")}
      </AdminButton>
    </div>
  );
}
