"use client";

import {
  documentMime,
  MediaBrowseSchema,
  MediaInputMimeSchema,
  MediaCollectionSchema,
  MediaFolderPageSchema,
  MediaFolderPathSchema,
  type MediaAsset,
  type MediaBrowse,
} from "@nextpress/shared/media";
import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  FaCloudUploadAlt,
  FaFilePdf,
  FaEllipsisV,
  FaFolder,
  FaFolderOpen,
  FaFolderPlus,
  FaChevronRight,
  FaCheckSquare,
  FaExchangeAlt,
  FaList,
  FaSortAmountDownAlt,
  FaSortAmountUpAlt,
  FaThLarge,
} from "react-icons/fa";
import useSWR, { useSWRConfig } from "swr";

import { jsonFetcher } from "@/lib/api";
import { useFormatter, useTranslations } from "@/lib/i18n/use-translations";
import { AdminTimestamp } from "@/lib/settings/admin-date-time";
import { ToolbarSearch } from "@/ui/components/DataList/ToolbarSearch";
import { useTextOverflow } from "@/ui/components/TruncatedText/useTextOverflow";
import {
  AdminButton,
  AdminIconButton,
  AdminToggleButton,
  Select,
} from "@/ui/primitives";
import { AdminFormDialog } from "@/ui/primitives/AdminDialogHeader/AdminFormDialog";
import { ConfirmDialog, useConfirmDialog } from "@/ui/primitives/ConfirmDialog";
import {
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
} from "@/ui/primitives/Dropdown";
import { Tooltip } from "@/ui/primitives/Tooltip/Tooltip";

import { FolderDestination } from "./FolderDestination";
import styles from "./MediaBrowser.module.css";
import segmentedStyles from "../MediaLibrary/MediaLibrary.module.css";
import { MediaThumbnail } from "../MediaThumbnail";
import { MediaUploads } from "../MediaUploads/MediaUploads";
import { useSegmentIndicator } from "../useSegmentIndicator";

export const initialMediaQuery = MediaBrowseSchema.parse({});

type FolderRecord = {
  id: string;
  name: string;
  parentId: string | null;
};

type FolderDialogAction = "create" | "rename" | "move" | "moveAssets";

type BrowserProps = {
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
const librarySortChoices = {
  newest: { sort: "createdAt", direction: "desc" },
  oldest: { sort: "createdAt", direction: "asc" },
  name: { sort: "filename", direction: "asc" },
  largest: { sort: "size", direction: "desc" },
  updated: { sort: "updatedAt", direction: "desc" },
} as const;

type LibrarySortKey = keyof typeof librarySortChoices;

function librarySortKey(query: MediaBrowse): LibrarySortKey {
  const match = (Object.keys(librarySortChoices) as LibrarySortKey[]).find(
    (key) =>
      librarySortChoices[key].sort === query.sort &&
      librarySortChoices[key].direction === query.direction,
  );

  return match ?? "newest";
}

function parseLibrarySortKey(value: string | null): LibrarySortKey | null {
  return (
    (Object.keys(librarySortChoices) as LibrarySortKey[]).find(
      (key) => key === value,
    ) ?? null
  );
}

async function fetchCollection(url: string) {
  return MediaCollectionSchema.parse(
    await jsonFetcher<unknown>(url, { cache: "no-store" }),
  );
}

function MediaAssetButton({
  className,
  pressed,
  onClick,
  label,
  filename,
  list,
  thumbnail,
  children,
}: {
  className: string;
  pressed?: boolean;
  onClick: () => void;
  label: string;
  filename?: string;
  list: boolean;
  thumbnail: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  const { ref: titleRef, truncated: titleTruncated } = useTextOverflow(label);
  const { ref: filenameRef, truncated: filenameTruncated } = useTextOverflow(
    filename ?? "",
  );

  return (
    <Tooltip
      id={id}
      enabled={titleTruncated || filenameTruncated}
      touchPreview
      content={
        filename ? (
          <>
            {label}
            <br />
            {filename}
          </>
        ) : (
          label
        )
      }
    >
      <button
        type="button"
        className={className}
        aria-pressed={pressed}
        onClick={onClick}
      >
        <span
          className={
            list
              ? "grid grid-cols-[3rem_minmax(0,1fr)] items-center gap-3"
              : "grid grid-cols-[minmax(0,1fr)] gap-2"
          }
        >
          {thumbnail}
          <span className="min-w-0 wrap-anywhere">
            <span ref={titleRef} className="admin-ellipsis">
              {label}
            </span>
            {filename && (
              <small ref={filenameRef} className="admin-ellipsis">
                {filename}
              </small>
            )}
            {children}
          </span>
        </span>
      </button>
    </Tooltip>
  );
}

export function MediaBrowser({
  query,
  onQuery,
  view = "grid",
  onView,
  onAsset,
  selected,
  library,
  canManageFolders = false,
  showUploads = true,
  documents = false,
  all = false,
  kindControl,
  activeAssetId,
  onUploadTile,
  onSelectionModeChange,
  dropAreaProps,
  dropOverlay,
  renderPanel,
}: BrowserProps) {
  const text = useTranslations("media");
  const libraryPresentation = Boolean(library || onUploadTile);
  const { number } = useFormatter();
  const documentText = useTranslations("documents");
  const filtersRef = useRef<HTMLFormElement>(null);
  const viewRef = useSegmentIndicator(view, Boolean(onView));
  const { mutate: mutateCache } = useSWRConfig();
  const [folderDialog, setFolderDialog] = useState<{
    action: FolderDialogAction;
    folder: FolderRecord | null;
  } | null>(null);
  const [folderName, setFolderName] = useState("");
  const [folderParentId, setFolderParentId] = useState("");
  const [folderPending, setFolderPending] = useState(false);
  const [folderError, setFolderError] = useState(false);
  const deleteFolderDialog = useConfirmDialog<string>();
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [moveError, setMoveError] = useState(false);
  const [selectionLimitReached, setSelectionLimitReached] = useState(false);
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

  const { data, error, isLoading, mutate } = useSWR(
    `${documents ? "/api/documents" : "/api/media/library"}?${params}`,
    fetchCollection,
    { shouldRetryOnError: false },
  );
  const folderParams = new URLSearchParams({ limit: "40" });

  if (query.folderId) {
    folderParams.set("parentId", query.folderId);
  }

  const folderKey = `/api/media/folders?${folderParams}`;
  const {
    data: folderPage,
    error: foldersError,
    isLoading: foldersLoading,
    mutate: mutateFolders,
  } = useSWR(
    folderKey,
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
  const currentFolder = folderPath?.at(-1);
  const childFolders = folderPage?.items ?? [];

  const hasFilters = Boolean(query.q || query.mime || query.page > 1);

  function submitFilters(form: HTMLFormElement) {
    const values = new FormData(form);
    const libraryChoice = libraryPresentation
      ? librarySortChoices[
          parseLibrarySortKey(values.get("sort") as string | null) ??
            librarySortKey(query)
        ]
      : null;

    const next = MediaBrowseSchema.parse({
      q: values.get("q"),
      sort: libraryChoice?.sort ?? values.get("sort"),
      direction: libraryChoice?.direction ?? query.direction,
      mime: values.get("mime") || undefined,
    });

    onQuery(next);
  }

  function applyFilterSelection() {
    const form = filtersRef.current;

    if (form) {
      submitFilters(form);
    }
  }

  function openFolderDialog(
    action: FolderDialogAction,
    folder: FolderRecord | null = null,
  ) {
    setFolderName(folder?.name ?? "");
    setFolderParentId(folder?.parentId ?? query.folderId ?? "");
    setFolderError(false);
    setFolderDialog({ action, folder });
  }

  async function saveFolder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!folderDialog) {
      return;
    }

    setFolderError(false);
    setFolderPending(true);

    try {
      if (folderDialog.action === "moveAssets") {
        await jsonFetcher("/api/media/folders/move", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ids: selectedIds,
            folderId: folderParentId || null,
          }),
        });
        setSelectedIds([]);
        await mutateCache(
          (key) =>
            typeof key === "string" &&
            (key.startsWith("/api/media/library?") ||
              key.startsWith("/api/documents?")),
        );
      } else {
        await jsonFetcher(
          folderDialog.action === "create"
            ? "/api/media/folders"
            : `/api/media/folders/${folderDialog.folder?.id}`,
          {
            method: folderDialog.action === "create" ? "POST" : "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name:
                folderDialog.action === "move"
                  ? folderDialog.folder?.name
                  : folderName,
              parentId:
                folderDialog.action === "rename"
                  ? folderDialog.folder?.parentId
                  : folderParentId || null,
            }),
          },
        );
        await mutateCache(
          (key) =>
            typeof key === "string" && key.startsWith("/api/media/folders"),
        );
      }

      setFolderDialog(null);
    } catch {
      setFolderError(true);
    } finally {
      setFolderPending(false);
    }
  }

  async function moveSelected() {
    setMoveError(false);
    setSelectionLimitReached(false);
    setFolderParentId(query.folderId ?? "");
    setFolderError(false);
    setFolderDialog({ action: "moveAssets", folder: null });
  }

  async function deleteFolder(id: string) {
    setFolderError(false);

    await jsonFetcher(`/api/media/folders/${id}`, { method: "DELETE" });
    await mutateCache(
      (key) => typeof key === "string" && key.startsWith("/api/media/folders"),
    );
  }

  return (
    <div className="grid min-w-0 gap-4">
      {showUploads && (
        <MediaUploads
          all={all}
          documents={documents}
          onAssetUploaded={() => void mutate()}
          onUploaded={() => void mutate()}
        />
      )}
      <div className={styles.layout} data-panel={false}>
        <div
          className={styles.surface}
          data-library={library || undefined}
          data-upload-selection={
            (!library && Boolean(onUploadTile)) || undefined
          }
        >
          <form
            ref={filtersRef}
            key={params.toString()}
            className={`admin-filter-toolbar ${styles.toolbar}`}
            onSubmit={(event) => {
              event.preventDefault();
              event.stopPropagation();
              submitFilters(event.currentTarget);
            }}
          >
            {kindControl}
            <ToolbarSearch
              name="q"
              aria-label={documents ? documentText("search") : text("search")}
              defaultValue={query.q}
              maxLength={100}
              placeholder={
                documents
                  ? documentText("search")
                  : query.folderId
                    ? text("searchInFolder")
                    : text("search")
              }
              submitLabel={text("searchButton")}
            />
            {!documents && (
              <Select
                id="media-format"
                name="mime"
                aria-label={text("format")}
                defaultValue={query.mime ?? ""}
                className="select-sm"
                options={[
                  { value: "", label: all ? text("allFiles") : text("any") },
                  ...MediaInputMimeSchema.options.map((mime) => ({
                    value: mime,
                    label: mime.slice(6).toUpperCase(),
                  })),
                  ...(all ? [{ value: documentMime, label: "PDF" }] : []),
                ]}
                onChangeAction={applyFilterSelection}
              />
            )}
            <div
              className={styles.sortGroup}
              role="group"
              aria-label={text("sort")}
            >
              {libraryPresentation ? (
                <Select
                  id="media-sort"
                  name="sort"
                  aria-label={text("sort")}
                  defaultValue={librarySortKey(query)}
                  className="select-sm"
                  options={[
                    { value: "newest", label: text("sortNewest") },
                    { value: "oldest", label: text("sortOldest") },
                    { value: "name", label: text("sortName") },
                    { value: "largest", label: text("sortLargest") },
                    ...(query.sort === "updatedAt"
                      ? [{ value: "updated", label: text("updatedAt") }]
                      : []),
                  ]}
                  onChangeAction={applyFilterSelection}
                />
              ) : (
                <Select
                  id="media-sort"
                  name="sort"
                  aria-label={text("sort")}
                  defaultValue={query.sort}
                  className="select-sm"
                  options={[
                    { value: "createdAt", label: text("createdAt") },
                    { value: "updatedAt", label: text("updatedAt") },
                    { value: "filename", label: text("filename") },
                    { value: "size", label: text("size") },
                  ]}
                  onChangeAction={applyFilterSelection}
                />
              )}
              {!libraryPresentation && (
                <AdminIconButton
                  icon={
                    query.direction === "asc"
                      ? FaSortAmountUpAlt
                      : FaSortAmountDownAlt
                  }
                  iconSize={18}
                  variant="ghost"
                  className="admin-plain-icon-button"
                  aria-label={
                    query.direction === "asc" ? text("newest") : text("oldest")
                  }
                  title={
                    query.direction === "asc" ? text("newest") : text("oldest")
                  }
                  onClick={() =>
                    onQuery({
                      ...query,
                      direction: query.direction === "asc" ? "desc" : "asc",
                      page: 1,
                    })
                  }
                />
              )}
            </div>
            {onView && (
              <div
                ref={viewRef}
                className={`${styles.viewGroup} ${segmentedStyles.segmented}`}
                role="group"
                aria-label={text("view")}
              >
                <AdminToggleButton
                  icon={FaThLarge}
                  iconSize={18}
                  variant="ghost"
                  className="admin-plain-icon-button"
                  pressed={view === "grid"}
                  aria-label={text("grid")}
                  title={text("grid")}
                  onClick={() => onView("grid")}
                />
                <AdminToggleButton
                  icon={FaList}
                  iconSize={18}
                  variant="ghost"
                  className="admin-plain-icon-button"
                  pressed={view === "list"}
                  aria-label={text("list")}
                  title={text("list")}
                  onClick={() => onView("list")}
                />
              </div>
            )}
          </form>
          <div
            className={styles.body}
            data-panel={Boolean(renderPanel && activeAssetId)}
          >
            <div className={styles.content}>
              {foldersLoading && <p role="status">{text("loadingFolders")}</p>}
              {foldersError && (
                <p role="alert">{text("folderOperationError")}</p>
              )}
              <div className={styles.folderToolbar}>
                {folderPage && (
                  <nav aria-label={text("folderNavigation")}>
                    <ol className={styles.breadcrumbs}>
                      <li>
                        <FaFolderOpen
                          aria-hidden="true"
                          className={styles.pathIcon}
                        />
                        {currentFolder ? (
                          <button
                            type="button"
                            onClick={() =>
                              onQuery({
                                ...query,
                                folderId: undefined,
                                page: 1,
                              })
                            }
                          >
                            {text("rootFolder")}
                          </button>
                        ) : (
                          <span aria-current="page">{text("rootFolder")}</span>
                        )}
                      </li>
                      {(folderPath ?? []).map((folder, index, path) => (
                        <li key={folder.id}>
                          <FaChevronRight
                            aria-hidden="true"
                            className={styles.pathSeparator}
                          />
                          {index === path.length - 1 ? (
                            <span aria-current="page">{folder.name}</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                onQuery({
                                  ...query,
                                  folderId: folder.id,
                                  page: 1,
                                })
                              }
                            >
                              {folder.name}
                            </button>
                          )}
                        </li>
                      ))}
                    </ol>
                  </nav>
                )}
                <div className={styles.folderToolbarActions}>
                  {canManageFolders && (
                    <AdminButton
                      type="button"
                      variant="ghost"
                      icon={FaFolderPlus}
                      title={text("newFolder")}
                      className={styles.toolbarAction}
                      onClick={() => openFolderDialog("create")}
                    >
                      {text("newFolder")}
                    </AdminButton>
                  )}
                  {library && (
                    <AdminButton
                      type="button"
                      variant={selectMode ? "soft" : "ghost"}
                      icon={FaCheckSquare}
                      title={
                        selectMode
                          ? text("cancelSelection")
                          : text("selectMedia")
                      }
                      className={styles.toolbarAction}
                      aria-pressed={selectMode}
                      onClick={() => {
                        onSelectionModeChange?.(!selectMode);
                        setSelectMode((mode) => !mode);
                        setSelectedIds([]);
                        setSelectionLimitReached(false);
                        setMoveError(false);
                      }}
                    >
                      {selectMode
                        ? text("cancelSelection")
                        : text("selectMedia")}
                    </AdminButton>
                  )}
                  {selectMode && selectedIds.length > 0 && (
                    <>
                      <span className={styles.selectionCount} role="status">
                        {text("selected")}: {selectedIds.length}
                      </span>
                      <AdminButton
                        type="button"
                        variant="ghost"
                        icon={FaExchangeAlt}
                        title={text("moveSelected")}
                        className={styles.toolbarAction}
                        onClick={() => void moveSelected()}
                      >
                        {text("moveSelected")}
                      </AdminButton>
                    </>
                  )}
                </div>
              </div>
              {moveError && <p role="alert">{text("moveError")}</p>}
              {selectionLimitReached && (
                <p role="alert">{text("selectionLimit")}</p>
              )}
              {canManageFolders && folderError && !folderDialog && (
                <p role="alert">{text("folderOperationError")}</p>
              )}
              {childFolders.length > 0 && (
                <ul aria-label={text("folders")} className={styles.folderGrid}>
                  {childFolders.map((folder) => (
                    <li key={folder.id} className={styles.folderItem}>
                      <button
                        type="button"
                        className={styles.folderOpen}
                        onClick={() =>
                          onQuery({ ...query, folderId: folder.id, page: 1 })
                        }
                      >
                        <FaFolder
                          aria-hidden="true"
                          className={styles.folderIcon}
                        />
                        <span className={styles.folderText}>
                          <span className="admin-ellipsis">{folder.name}</span>
                          <small>
                            {folder.childCount} {text("folders")} ·{" "}
                            {folder.mediaCount} {text("mediaFiles")}
                          </small>
                        </span>
                      </button>
                      {canManageFolders && (
                        <Dropdown align="end">
                          <DropdownTrigger
                            ariaLabel={`${text("folderActions")}: ${folder.name}`}
                            className="admin-button-square"
                          >
                            <FaEllipsisV aria-hidden="true" />
                          </DropdownTrigger>
                          <DropdownMenu
                            aria-label={`${text("folderActions")}: ${folder.name}`}
                          >
                            <DropdownItem
                              itemKey="rename"
                              onClick={() => openFolderDialog("rename", folder)}
                            >
                              {text("renameFolder")}
                            </DropdownItem>
                            <DropdownItem
                              itemKey="move"
                              onClick={() => openFolderDialog("move", folder)}
                            >
                              {text("moveFolder")}
                            </DropdownItem>
                            <DropdownItem
                              itemKey="delete"
                              color="danger"
                              onClick={() => deleteFolderDialog.show(folder.id)}
                            >
                              {text("deleteFolder")}
                            </DropdownItem>
                          </DropdownMenu>
                        </Dropdown>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {folderPage?.nextCursor && (
                <AdminButton
                  type="button"
                  variant="outline"
                  onClick={async () => {
                    const nextParams = new URLSearchParams({ limit: "40" });

                    if (query.folderId) {
                      nextParams.set("parentId", query.folderId);
                    }

                    if (folderPage.nextCursor) {
                      nextParams.set("cursor", folderPage.nextCursor);
                    }

                    const next = await jsonFetcher<unknown>(
                      `/api/media/folders?${nextParams}`,
                    );

                    const page = MediaFolderPageSchema.parse(next);
                    await mutateFolders(
                      (current) => ({
                        items: [...(current?.items ?? []), ...page.items],
                        nextCursor: page.nextCursor,
                      }),
                      { revalidate: false },
                    );
                  }}
                >
                  {text("loadMore")}
                </AdminButton>
              )}
              <div className={styles.dropArea} {...dropAreaProps}>
                {dropOverlay}
                {error && (
                  <div className="flex flex-wrap items-center gap-2">
                    <p role="alert">
                      {documents
                        ? documentText("loadError")
                        : text("loadError")}
                    </p>
                    <AdminButton
                      type="button"
                      variant="outline"
                      onClick={() => void mutate()}
                    >
                      {text("retry")}
                    </AdminButton>
                  </div>
                )}
                {isLoading && (
                  <p role="status">
                    {documents ? documentText("loading") : text("loading")}
                  </p>
                )}
                {!isLoading && !error && data && data.items.length === 0 && (
                  <div
                    className="grid justify-items-center gap-2 py-10 text-center"
                    role="status"
                  >
                    {hasFilters ? (
                      <>
                        <h2 className="font-semibold">{text("noMatches")}</h2>
                        <p className="max-w-prose text-sm text-(--text-muted)">
                          {text("noMatchesDescription")}
                        </p>
                      </>
                    ) : (
                      <>
                        <FaFolder
                          aria-hidden
                          className="size-10 text-(--text-muted)"
                        />
                        <h2 className="font-semibold">
                          {query.folderId
                            ? text("emptyFolderHeading")
                            : text("emptyHeading")}
                        </h2>
                        <p className="max-w-prose text-sm text-(--text-muted)">
                          {query.folderId
                            ? text("emptyFolderDescription")
                            : text("emptyDescription")}
                        </p>
                        {onUploadTile && !selectMode && (
                          <AdminButton type="button" onClick={onUploadTile}>
                            {text("uploadFiles")}
                          </AdminButton>
                        )}
                      </>
                    )}
                  </div>
                )}
                {data && data.items.length > 0 && (
                  <ul
                    className={
                      view === "grid" ? styles.assetGrid : "grid gap-1"
                    }
                  >
                    {onUploadTile &&
                      view === "grid" &&
                      !query.q &&
                      !selectMode && (
                        <li className={styles.assetCell}>
                          <button
                            type="button"
                            className={styles.uploadTile}
                            onClick={onUploadTile}
                          >
                            <FaCloudUploadAlt aria-hidden="true" size={22} />
                            <span>{text("dropTileTitle")}</span>
                            <small>{text("dropTileHint")}</small>
                          </button>
                        </li>
                      )}
                    {data.items.map((asset) => {
                      const active = library
                        ? selectMode
                          ? selectedIds.includes(asset.id)
                          : asset.id === activeAssetId
                        : selected?.includes(asset.id);
                      const name = asset.filename ?? asset.id;
                      const isDocument = asset.mime === documentMime;

                      return (
                        <li
                          key={asset.id}
                          className={
                            view === "grid" ? styles.assetCell : "min-w-0"
                          }
                        >
                          <MediaAssetButton
                            pressed={active}
                            onClick={() => {
                              if (library && selectMode) {
                                setSelectedIds((ids) => {
                                  if (ids.includes(asset.id)) {
                                    return ids.filter((id) => id !== asset.id);
                                  }

                                  if (ids.length >= 100) {
                                    setSelectionLimitReached(true);

                                    return ids;
                                  }

                                  return [...ids, asset.id];
                                });
                              } else {
                                onAsset(asset);
                              }
                            }}
                            label={
                              asset.title ||
                              (isDocument ? asset.caption : null) ||
                              name
                            }
                            filename={
                              asset.title || (isDocument && asset.caption)
                                ? name
                                : undefined
                            }
                            list={view === "list"}
                            thumbnail={
                              isDocument ? (
                                <FaFilePdf aria-hidden="true" />
                              ) : (
                                <MediaThumbnail asset={{ ...asset, alt: "" }} />
                              )
                            }
                            className={`${view === "grid" ? styles.assetTile : "w-full rounded-lg border p-2 text-start hover:bg-(--surface-subtle) focus-visible:outline-2 focus-visible:outline-(--focus-color)"} ${active ? "border-(--accent-solid) bg-(--surface-subtle)" : "border-(--surface-border)"}`}
                          >
                            {view === "list" && (
                              <small className="block text-(--text-muted)">
                                {asset.originalMime ?? asset.mime} ·{" "}
                                {asset.size === null
                                  ? text("unknown")
                                  : `${number(Math.ceil(asset.size / 1024))} KiB`}
                                {asset.width && asset.height && (
                                  <>
                                    {" "}
                                    · {asset.width} × {asset.height} px
                                  </>
                                )}
                                {!isDocument && (
                                  <>
                                    {" "}
                                    · {text("createdAt")}{" "}
                                    <AdminTimestamp value={asset.createdAt} />
                                  </>
                                )}
                              </small>
                            )}
                            {isDocument && (
                              <small className="block text-(--text-muted)">
                                {text("createdAt")}{" "}
                                <AdminTimestamp value={asset.createdAt} />
                                {asset.updatedAt && (
                                  <>
                                    {" "}
                                    · {text("updatedAt")}{" "}
                                    <AdminTimestamp value={asset.updatedAt} />
                                  </>
                                )}
                              </small>
                            )}
                            {library && !isDocument && !asset.alt && (
                              <small className={styles.missingAlt}>
                                {text("missingAltText")}
                              </small>
                            )}
                            {active && !library && (
                              <small className="block font-semibold">
                                {text("selected")}
                              </small>
                            )}
                          </MediaAssetButton>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
              {(query.page > 1 || data?.hasMore) && (
                <div className="flex flex-wrap items-center gap-2">
                  <AdminButton
                    type="button"
                    variant="outline"
                    disabled={query.page <= 1}
                    onClick={() => onQuery({ ...query, page: query.page - 1 })}
                  >
                    {text("previous")}
                  </AdminButton>
                  <span>
                    {text("page")} {query.page}
                  </span>
                  <AdminButton
                    type="button"
                    variant="outline"
                    disabled={!data?.hasMore}
                    onClick={() => onQuery({ ...query, page: query.page + 1 })}
                  >
                    {text("next")}
                  </AdminButton>
                </div>
              )}
            </div>
          </div>
          {libraryPresentation && (
            <footer className={styles.footer}>
              <span>
                {text(
                  childFolders.length === 1
                    ? "folderCountOne"
                    : "folderCountOther",
                  { count: number(childFolders.length) },
                )}
                {" · "}
                {text(
                  data?.items.length === 1 ? "fileCountOne" : "fileCountOther",
                  { count: number(data?.items.length ?? 0) },
                )}
                {" · "}
                {text("uploadLimits")}
                {!selectMode && (
                  <span className={styles.uploadHint}>
                    {text("uploadDropHint")}
                  </span>
                )}
              </span>
              <span>
                {selectMode
                  ? text("selectedCount", { count: number(selectedIds.length) })
                  : !library
                    ? text("selectionGuidance")
                    : activeAssetId
                      ? null
                      : text("clickForDetails")}
              </span>
            </footer>
          )}
        </div>
        {renderPanel?.({
          moveAssets: (ids) => {
            setSelectedIds(ids);
            void moveSelected();
          },
        })}
      </div>
      <AdminFormDialog
        open={folderDialog !== null}
        title={
          folderDialog?.action === "create"
            ? text("newFolder")
            : folderDialog?.action === "rename"
              ? text("renameFolder")
              : folderDialog?.action === "moveAssets"
                ? text("moveSelected")
                : text("moveFolder")
        }
        pending={folderPending}
        onClose={() => setFolderDialog(null)}
      >
        <form className="mt-4 grid gap-4" onSubmit={saveFolder}>
          {(folderDialog?.action === "create" ||
            folderDialog?.action === "rename") && (
            <label className="form-control">
              <span className="label">{text("folderName")}</span>
              <input
                className="input"
                autoFocus
                maxLength={100}
                required
                value={folderName}
                onChange={(event) => setFolderName(event.target.value)}
              />
            </label>
          )}
          {(folderDialog?.action === "create" ||
            folderDialog?.action === "move" ||
            folderDialog?.action === "moveAssets") && (
            <div className="grid gap-2">
              <span className="label">{text("parentFolder")}</span>
              <FolderDestination
                key={`${folderDialog.action}-${folderDialog.folder?.id ?? "assets"}`}
                initialFolderId={folderParentId || null}
                excludedFolderId={folderDialog.folder?.id}
                onSelect={(id) => setFolderParentId(id ?? "")}
              />
            </div>
          )}
          {folderError && (
            <p role="alert">
              {folderDialog?.action === "moveAssets"
                ? text("moveError")
                : text("folderOperationError")}
            </p>
          )}
          <div className="mt-2 flex flex-wrap justify-end gap-2">
            <AdminButton
              type="button"
              variant="ghost"
              disabled={folderPending}
              onClick={() => setFolderDialog(null)}
            >
              {text("cancel")}
            </AdminButton>
            <AdminButton type="submit" disabled={folderPending}>
              {folderDialog?.action === "moveAssets"
                ? text("moveSelected")
                : text("saveFolder")}
            </AdminButton>
          </div>
        </form>
      </AdminFormDialog>
      <ConfirmDialog
        open={deleteFolderDialog.open}
        title={text("deleteFolder")}
        confirmLabel={text("deleteFolder")}
        confirmColor="error"
        loading={deleteFolderDialog.pending}
        error={deleteFolderDialog.error}
        onConfirmAction={() => deleteFolderDialog.run(deleteFolder)}
        onCancelAction={deleteFolderDialog.hide}
      >
        {text("deleteFolderDescription")}
      </ConfirmDialog>
    </div>
  );
}
