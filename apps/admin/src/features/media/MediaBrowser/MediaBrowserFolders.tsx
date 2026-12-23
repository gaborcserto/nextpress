import {
  MediaFolderPageSchema,
  type MediaBrowse,
} from "@nextpress/shared/media";
import {
  FaCheckSquare,
  FaChevronRight,
  FaEllipsisV,
  FaExchangeAlt,
  FaFolder,
  FaFolderOpen,
  FaFolderPlus,
} from "react-icons/fa";
import { type KeyedMutator } from "swr";

import { jsonFetcher } from "@/lib/api";
import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminButton } from "@/ui/primitives";
import {
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
} from "@/ui/primitives/Dropdown";

import { type FolderRecord } from "./media-browser-model";
import styles from "./MediaBrowser.module.css";
import { type FolderDialog } from "./use-folder-dialog";
import { type LibrarySelection } from "./use-library-selection";
import { type MediaBrowserData } from "./use-media-browser-data";

type FolderPage = NonNullable<MediaBrowserData["folderPage"]>;
type ChildFolder = FolderPage["items"][number];

type FolderAreaProps = {
  browser: MediaBrowserData;
  query: MediaBrowse;
  onQuery: (query: MediaBrowse) => void;
  library: boolean;
  canManageFolders: boolean;
  folders: FolderDialog;
  selection: LibrarySelection;
};

/** Folder navigation, folder and selection actions, and the subfolders of the current folder. */
export function MediaBrowserFolders(props: FolderAreaProps) {
  const { browser, query, onQuery, canManageFolders, folders, selection } =
    props;

  return (
    <>
      <FolderStatus browser={browser} />
      <FolderToolbar {...props} />
      <FolderMessages
        selection={selection}
        canManageFolders={canManageFolders}
        folders={folders}
      />
      {browser.childFolders.length > 0 && (
        <FolderList
          folders={browser.childFolders}
          query={query}
          onQuery={onQuery}
          canManageFolders={canManageFolders}
          dialog={folders}
        />
      )}
      {browser.folderPage?.nextCursor && (
        <LoadMoreFolders
          folderPage={browser.folderPage}
          folderId={query.folderId}
          mutateFolders={browser.mutateFolders}
        />
      )}
    </>
  );
}

/** Loading and failure of the folder list. */
function FolderStatus({ browser }: { browser: MediaBrowserData }) {
  const text = useTranslations("media");

  return (
    <>
      {browser.foldersLoading && <p role="status">{text("loadingFolders")}</p>}
      {browser.foldersError && (
        <p role="alert">{text("folderOperationError")}</p>
      )}
    </>
  );
}

/** Move and selection problems, and folder errors that are not already shown in the folder dialog. */
function FolderMessages({
  selection,
  canManageFolders,
  folders,
}: {
  selection: LibrarySelection;
  canManageFolders: boolean;
  folders: FolderDialog;
}) {
  const text = useTranslations("media");

  return (
    <>
      {selection.moveError && <p role="alert">{text("moveError")}</p>}
      {selection.selectionLimitReached && (
        <p role="alert">{text("selectionLimit")}</p>
      )}
      {canManageFolders && folders.folderError && !folders.folderDialog && (
        <p role="alert">{text("folderOperationError")}</p>
      )}
    </>
  );
}

/** The breadcrumb path on the left and the folder and selection actions on the right. */
function FolderToolbar({
  browser,
  query,
  onQuery,
  library,
  canManageFolders,
  folders,
  selection,
}: FolderAreaProps) {
  return (
    <div className={styles.folderToolbar}>
      {browser.folderPage && (
        <FolderBreadcrumbs
          query={query}
          onQuery={onQuery}
          currentFolder={browser.currentFolder}
          folderPath={browser.folderPath}
        />
      )}
      <div className={styles.folderToolbarActions}>
        {canManageFolders && <NewFolderButton folders={folders} />}
        {library && <SelectionButton selection={selection} />}
        {selection.selectMode && selection.selectedIds.length > 0 && (
          <SelectedActions
            folders={folders}
            selectedCount={selection.selectedIds.length}
          />
        )}
      </div>
    </div>
  );
}

function SelectedActions({
  folders,
  selectedCount,
}: {
  folders: FolderDialog;
  selectedCount: number;
}) {
  const text = useTranslations("media");

  return (
    <>
      <span className={styles.selectionCount} role="status">
        {text("selected")}: {selectedCount}
      </span>
      <AdminButton
        type="button"
        variant="ghost"
        icon={FaExchangeAlt}
        title={text("moveSelected")}
        className={styles.toolbarAction}
        onClick={() => folders.moveSelected()}
      >
        {text("moveSelected")}
      </AdminButton>
    </>
  );
}

function NewFolderButton({ folders }: { folders: FolderDialog }) {
  const text = useTranslations("media");

  return (
    <AdminButton
      type="button"
      variant="ghost"
      icon={FaFolderPlus}
      title={text("newFolder")}
      className={styles.toolbarAction}
      onClick={() => folders.openFolderDialog("create")}
    >
      {text("newFolder")}
    </AdminButton>
  );
}

function SelectionButton({ selection }: { selection: LibrarySelection }) {
  const text = useTranslations("media");

  return (
    <AdminButton
      type="button"
      variant={selection.selectMode ? "soft" : "ghost"}
      icon={FaCheckSquare}
      title={
        selection.selectMode ? text("cancelSelection") : text("selectMedia")
      }
      className={styles.toolbarAction}
      aria-pressed={selection.selectMode}
      onClick={selection.toggleSelectMode}
    >
      {selection.selectMode ? text("cancelSelection") : text("selectMedia")}
    </AdminButton>
  );
}

function FolderBreadcrumbs({
  query,
  onQuery,
  currentFolder,
  folderPath,
}: {
  query: MediaBrowse;
  onQuery: (query: MediaBrowse) => void;
  currentFolder: FolderRecord | undefined;
  folderPath: MediaBrowserData["folderPath"];
}) {
  const text = useTranslations("media");

  return (
    <nav aria-label={text("folderNavigation")}>
      <ol className={styles.breadcrumbs}>
        <li>
          <FaFolderOpen aria-hidden="true" className={styles.pathIcon} />
          {currentFolder ? (
            <button
              type="button"
              onClick={() =>
                onQuery({ ...query, folderId: undefined, page: 1 })
              }
            >
              {text("rootFolder")}
            </button>
          ) : (
            <span aria-current="page">{text("rootFolder")}</span>
          )}
        </li>
        {(folderPath ?? []).map((folder, index, path) => (
          <BreadcrumbFolder
            key={folder.id}
            folder={folder}
            current={index === path.length - 1}
            onOpen={() => onQuery({ ...query, folderId: folder.id, page: 1 })}
          />
        ))}
      </ol>
    </nav>
  );
}

function BreadcrumbFolder({
  folder,
  current,
  onOpen,
}: {
  folder: FolderRecord;
  current: boolean;
  onOpen: () => void;
}) {
  return (
    <li>
      <FaChevronRight aria-hidden="true" className={styles.pathSeparator} />
      {current ? (
        <span aria-current="page">{folder.name}</span>
      ) : (
        <button type="button" onClick={onOpen}>
          {folder.name}
        </button>
      )}
    </li>
  );
}

function FolderList({
  folders,
  query,
  onQuery,
  canManageFolders,
  dialog,
}: {
  folders: FolderPage["items"];
  query: MediaBrowse;
  onQuery: (query: MediaBrowse) => void;
  canManageFolders: boolean;
  dialog: FolderDialog;
}) {
  const text = useTranslations("media");

  return (
    <ul aria-label={text("folders")} className={styles.folderGrid}>
      {folders.map((folder) => (
        <li key={folder.id} className={styles.folderItem}>
          <FolderOpenButton
            folder={folder}
            onOpen={() => onQuery({ ...query, folderId: folder.id, page: 1 })}
          />
          {canManageFolders && (
            <FolderActions folder={folder} dialog={dialog} />
          )}
        </li>
      ))}
    </ul>
  );
}

function FolderOpenButton({
  folder,
  onOpen,
}: {
  folder: ChildFolder;
  onOpen: () => void;
}) {
  const text = useTranslations("media");

  return (
    <button type="button" className={styles.folderOpen} onClick={onOpen}>
      <FaFolder aria-hidden="true" className={styles.folderIcon} />
      <span className={styles.folderText}>
        <span className="admin-ellipsis">{folder.name}</span>
        <small>
          {folder.childCount} {text("folders")} · {folder.mediaCount}{" "}
          {text("mediaFiles")}
        </small>
      </span>
    </button>
  );
}

/** Rename, move and delete for one subfolder. */
function FolderActions({
  folder,
  dialog,
}: {
  folder: ChildFolder;
  dialog: FolderDialog;
}) {
  const text = useTranslations("media");
  const label = `${text("folderActions")}: ${folder.name}`;

  return (
    <Dropdown align="end">
      <DropdownTrigger ariaLabel={label} className="admin-button-square">
        <FaEllipsisV aria-hidden="true" />
      </DropdownTrigger>
      <DropdownMenu aria-label={label}>
        <DropdownItem
          itemKey="rename"
          onClick={() => dialog.openFolderDialog("rename", folder)}
        >
          {text("renameFolder")}
        </DropdownItem>
        <DropdownItem
          itemKey="move"
          onClick={() => dialog.openFolderDialog("move", folder)}
        >
          {text("moveFolder")}
        </DropdownItem>
        <DropdownItem
          itemKey="delete"
          color="danger"
          onClick={() => dialog.deleteFolderDialog.show(folder.id)}
        >
          {text("deleteFolder")}
        </DropdownItem>
      </DropdownMenu>
    </Dropdown>
  );
}

function LoadMoreFolders({
  folderPage,
  folderId,
  mutateFolders,
}: {
  folderPage: FolderPage;
  folderId: string | null | undefined;
  mutateFolders: KeyedMutator<FolderPage>;
}) {
  const text = useTranslations("media");

  return (
    <AdminButton
      type="button"
      variant="outline"
      onClick={async () => {
        const nextParams = new URLSearchParams({ limit: "40" });

        if (folderId) {
          nextParams.set("parentId", folderId);
        }

        if (folderPage.nextCursor) {
          nextParams.set("cursor", folderPage.nextCursor);
        }

        const page = MediaFolderPageSchema.parse(
          await jsonFetcher<unknown>(`/api/media/folders?${nextParams}`),
        );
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
  );
}
