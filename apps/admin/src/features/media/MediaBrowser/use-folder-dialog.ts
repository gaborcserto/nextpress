import { type MediaBrowse } from "@nextpress/shared/media";
import { useState, type FormEvent } from "react";
import { useSWRConfig } from "swr";

import { jsonFetcher } from "@/lib/api";
import { useConfirmDialog } from "@/ui/primitives/ConfirmDialog";

import {
  type FolderDialogAction,
  type FolderRecord,
} from "./media-browser-model";

import type { LibrarySelection } from "./use-library-selection";

type MutateCache = ReturnType<typeof useSWRConfig>["mutate"];
type FolderDialogState = {
  action: FolderDialogAction;
  folder: FolderRecord | null;
} | null;

/** Moves the selected library items into a folder. */
async function requestMoveAssets(ids: string[], folderId: string | null) {
  await jsonFetcher("/api/media/folders/move", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ids, folderId }),
  });
}

/** Refreshes the library and documents lists after their items changed. */
async function refreshAssetLists(mutateCache: MutateCache) {
  await mutateCache(
    (key) =>
      typeof key === "string" &&
      (key.startsWith("/api/media/library?") ||
        key.startsWith("/api/documents?")),
  );
}

/** Creates, renames or moves one folder; the folder lists are refreshed afterwards. */
async function requestFolderSave(
  {
    action,
    folder,
    name,
    parentId,
  }: {
    action: Exclude<FolderDialogAction, "moveAssets">;
    folder: FolderRecord | null;
    name: string;
    parentId: string;
  },
  mutateCache: MutateCache,
) {
  await jsonFetcher(
    action === "create"
      ? "/api/media/folders"
      : `/api/media/folders/${folder?.id}`,
    {
      method: action === "create" ? "POST" : "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: action === "move" ? folder?.name : name,
        parentId: action === "rename" ? folder?.parentId : parentId || null,
      }),
    },
  );
  await mutateCache(
    (key) => typeof key === "string" && key.startsWith("/api/media/folders"),
  );
}

/** Deletes a folder; the folder lists are refreshed afterwards. */
async function requestDeleteFolder(id: string, mutateCache: MutateCache) {
  await jsonFetcher(`/api/media/folders/${id}`, { method: "DELETE" });
  await mutateCache(
    (key) => typeof key === "string" && key.startsWith("/api/media/folders"),
  );
}

/** Runs the open folder dialog: a move of selected items, or a folder create, rename or move. */
async function saveFolderDialog({
  dialog,
  name,
  parentId,
  selection,
  mutateCache,
  setPending,
  setError,
  close,
}: {
  dialog: NonNullable<FolderDialogState>;
  name: string;
  parentId: string;
  selection: LibrarySelection;
  mutateCache: MutateCache;
  setPending: (pending: boolean) => void;
  setError: (error: boolean) => void;
  close: () => void;
}) {
  setError(false);
  setPending(true);

  try {
    if (dialog.action === "moveAssets") {
      await requestMoveAssets(selection.selectedIds, parentId || null);
      selection.setSelectedIds([]);
      await refreshAssetLists(mutateCache);
    } else {
      await requestFolderSave(
        { action: dialog.action, folder: dialog.folder, name, parentId },
        mutateCache,
      );
    }

    close();
  } catch {
    setError(true);
  } finally {
    setPending(false);
  }
}

/** Folder dialog state: which action is open, its fields and its pending and error flags. */
function useFolderDialogState() {
  const [folderDialog, setFolderDialog] = useState<FolderDialogState>(null);
  const [folderName, setFolderName] = useState("");
  const [folderParentId, setFolderParentId] = useState("");
  const [folderPending, setFolderPending] = useState(false);
  const [folderError, setFolderError] = useState(false);
  const deleteFolderDialog = useConfirmDialog<string>();

  return {
    folderDialog,
    setFolderDialog,
    folderName,
    setFolderName,
    folderParentId,
    setFolderParentId,
    folderPending,
    setFolderPending,
    folderError,
    setFolderError,
    deleteFolderDialog,
  };
}

/** Folder create, rename, move and delete, and the move of selected library items, with their dialogs. */
export function useFolderDialog({
  query,
  selection,
}: {
  query: MediaBrowse;
  selection: LibrarySelection;
}) {
  const { mutate: mutateCache } = useSWRConfig();
  const state = useFolderDialogState();
  const { setFolderDialog, setFolderParentId, setFolderError } = state;

  return {
    ...state,
    closeDialog: () => setFolderDialog(null),
    openFolderDialog(
      action: FolderDialogAction,
      folder: FolderRecord | null = null,
    ) {
      state.setFolderName(folder?.name ?? "");
      setFolderParentId(folder?.parentId ?? query.folderId ?? "");
      setFolderError(false);
      setFolderDialog({ action, folder });
    },
    saveFolder(event: FormEvent<HTMLFormElement>) {
      event.preventDefault();

      if (state.folderDialog) {
        return saveFolderDialog({
          dialog: state.folderDialog,
          name: state.folderName,
          parentId: state.folderParentId,
          selection,
          mutateCache,
          setPending: state.setFolderPending,
          setError: setFolderError,
          close: () => setFolderDialog(null),
        });
      }
    },
    moveSelected() {
      selection.setMoveError(false);
      selection.setSelectionLimitReached(false);
      setFolderParentId(query.folderId ?? "");
      setFolderError(false);
      setFolderDialog({ action: "moveAssets", folder: null });
    },
    deleteFolder(id: string) {
      setFolderError(false);

      return requestDeleteFolder(id, mutateCache);
    },
  };
}

export type FolderDialog = ReturnType<typeof useFolderDialog>;
