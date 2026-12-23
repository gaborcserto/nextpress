import {
  MediaBrowseSchema,
  MediaCollectionSchema,
  type MediaAsset,
  type MediaBrowse,
} from "@nextpress/shared/media";
import { type ReactNode } from "react";

import { jsonFetcher } from "@/lib/api";

export const initialMediaQuery = MediaBrowseSchema.parse({});

export type FolderRecord = {
  id: string;
  name: string;
  parentId: string | null;
};

export type FolderDialogAction = "create" | "rename" | "move" | "moveAssets";

export type BrowserProps = {
  query: MediaBrowse;
  onQuery: (query: MediaBrowse) => void;
  view?: "grid" | "list";
  onView?: (view: "grid" | "list") => void;
  onAsset: (asset: MediaAsset) => void;
  selected?: readonly string[];
  library?: boolean;
  canManageFolders?: boolean;
  showUploads?: boolean;
  documents?: boolean;
  all?: boolean;
  /** Segmented file-type control shown at the start of the toolbar (library). */
  kindControl?: ReactNode;
  /** Tile currently shown in the details panel. */
  activeAssetId?: string;
  /** Opens the upload area from the dashed tile at the end of the grid (library). */
  onUploadTile?: () => void;
  onSelectionModeChange?: (active: boolean) => void;
  dropAreaProps?: React.HTMLAttributes<HTMLDivElement>;
  dropOverlay?: ReactNode;
  /** Details panel placed beside the grid; receives the folder move action. */
  renderPanel?: (helpers: { moveAssets: (ids: string[]) => void }) => ReactNode;
};

/** Library sort choices map the four spec options onto the API sort fields. */
export const librarySortChoices = {
  newest: { sort: "createdAt", direction: "desc" },
  oldest: { sort: "createdAt", direction: "asc" },
  name: { sort: "filename", direction: "asc" },
  largest: { sort: "size", direction: "desc" },
  updated: { sort: "updatedAt", direction: "desc" },
} as const;

export type LibrarySortKey = keyof typeof librarySortChoices;

export function librarySortKey(query: MediaBrowse): LibrarySortKey {
  const match = (Object.keys(librarySortChoices) as LibrarySortKey[]).find(
    (key) =>
      librarySortChoices[key].sort === query.sort &&
      librarySortChoices[key].direction === query.direction,
  );

  return match ?? "newest";
}

export function parseLibrarySortKey(
  value: string | null,
): LibrarySortKey | null {
  return (
    (Object.keys(librarySortChoices) as LibrarySortKey[]).find(
      (key) => key === value,
    ) ?? null
  );
}

export async function fetchCollection(url: string) {
  return MediaCollectionSchema.parse(
    await jsonFetcher<unknown>(url, { cache: "no-store" }),
  );
}

/** The asset collection request for the current query: the library or the documents endpoint. */
export function collectionParams(query: MediaBrowse, all: boolean) {
  const params = new URLSearchParams({
    page: String(query.page),
    sort: query.sort,
    direction: query.direction,
  });

  if (all) {
    params.set("kind", "all");
  }

  if (query.q) {
    params.set("q", query.q);
  }

  if (query.folderId) {
    params.set("folderId", query.folderId);
  }

  if (query.mime) {
    params.set("mime", query.mime);
  }

  return params;
}
