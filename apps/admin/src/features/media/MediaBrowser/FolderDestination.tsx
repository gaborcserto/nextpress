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

type FolderPage = ReturnType<typeof MediaFolderPageSchema.parse>;
type FolderPath = ReturnType<typeof MediaFolderPathSchema.parse>;

export function FolderDestination({
  initialFolderId,
  onSelect,
  excludedFolderId,
}: Props) {
  const text = useTranslations("media");
  const [folderId, setFolderId] = useState(initialFolderId);
  const [selectedFolderId, setSelectedFolderId] = useState(initialFolderId);
  const data = useFolderData(folderId);
  const excluded = data.path.some(({ id }) => id === excludedFolderId);

  return (
    <div className="grid gap-3">
      <FolderBreadcrumb path={data.path} onOpen={setFolderId} />
      <FolderChoices
        folders={data.folders}
        excludedFolderId={excludedFolderId}
        onOpen={setFolderId}
      />
      {data.isLoading && <p role="status">{text("loading")}</p>}
      {data.failed && <p role="alert">{text("folderOperationError")}</p>}
      {data.folders?.nextCursor && (
        <LoadMoreFoldersButton
          folders={data.folders}
          folderId={folderId}
          mutateFolders={data.mutateFolders}
        />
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

/** The folders in the current folder and the breadcrumb path to it, loaded from the API. */
function useFolderData(folderId: string | null) {
  const params = new URLSearchParams({ limit: "40" });

  if (folderId) {
    params.set("parentId", folderId);
  }

  const folderPage = useSWR(
    `/api/media/folders?${params}`,
    async (url: string) => MediaFolderPageSchema.parse(await jsonFetcher(url)),
    { shouldRetryOnError: false },
  );
  const folderPath = useSWR(
    folderId ? `/api/media/folders/${folderId}` : null,
    async (url: string) => MediaFolderPathSchema.parse(await jsonFetcher(url)),
    { shouldRetryOnError: false },
  );

  return {
    folders: folderPage.data,
    mutateFolders: folderPage.mutate,
    isLoading: folderPage.isLoading,
    failed: Boolean(folderPage.error || folderPath.error),
    path: folderPath.data ?? [],
  };
}

function LoadMoreFoldersButton({
  folders,
  folderId,
  mutateFolders,
}: {
  folders: FolderPage;
  folderId: string | null;
  mutateFolders: Parameters<typeof loadMoreFolders>[0]["mutateFolders"];
}) {
  const text = useTranslations("media");

  return (
    <AdminButton
      type="button"
      variant="outline"
      onClick={() => void loadMoreFolders({ folders, folderId, mutateFolders })}
    >
      {text("loadMore")}
    </AdminButton>
  );
}

/** Appends the next page of folders to the list already shown, without revalidating it. */
async function loadMoreFolders({
  folders,
  folderId,
  mutateFolders,
}: {
  folders: FolderPage;
  folderId: string | null;
  mutateFolders: (
    data: FolderPage,
    options: { revalidate: boolean },
  ) => Promise<unknown>;
}) {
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
}

function FolderBreadcrumb({
  path,
  onOpen,
}: {
  path: FolderPath;
  onOpen: (id: string | null) => void;
}) {
  const text = useTranslations("media");

  return (
    <nav aria-label={text("folderDestination")}>
      <ol className="flex flex-wrap items-center gap-2 text-sm">
        <li>
          <button type="button" onClick={() => onOpen(null)}>
            {text("rootFolder")}
          </button>
        </li>
        {path.map(({ id, name }, index) => (
          <li key={id}>
            <span aria-hidden="true"> / </span>
            {index === path.length - 1 ? (
              <span aria-current="page">{name}</span>
            ) : (
              <button type="button" onClick={() => onOpen(id)}>
                {name}
              </button>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

function FolderChoices({
  folders,
  excludedFolderId,
  onOpen,
}: {
  folders: FolderPage | undefined;
  excludedFolderId: string | undefined;
  onOpen: (id: string) => void;
}) {
  const text = useTranslations("media");
  const visible = (folders?.items ?? []).filter(
    ({ id }) => id !== excludedFolderId,
  );

  if (!visible.length) {
    return null;
  }

  return (
    <ul className="flex flex-wrap gap-2" aria-label={text("folders")}>
      {visible.map(({ id, name }) => (
        <li key={id}>
          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-md border border-(--surface-border) px-3 py-2 text-sm hover:bg-(--surface-subtle) focus-visible:outline-2 focus-visible:outline-(--focus-color)"
            onClick={() => onOpen(id)}
          >
            <FaFolder aria-hidden="true" />
            {name}
          </button>
        </li>
      ))}
    </ul>
  );
}
