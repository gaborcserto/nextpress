"use client";

import {
  AssetKindSchema,
  MediaBrowseSchema,
  type AssetKind,
  MediaIdSchema,
  type MediaBrowse,
} from "@nextpress/shared/media";
import { useSearchParams } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { FaUpload } from "react-icons/fa";
import { useSWRConfig } from "swr";

import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminButton, SegmentedControl } from "@/ui/primitives";
import { AdminFormDialog } from "@/ui/primitives/AdminDialogHeader/AdminFormDialog";
import { AdminPageLayout } from "@/ui/shell/AdminPageLayout";

import { isMediaBrowseKey } from "../media-browse-key";
import { useMediaDrop } from "../useMediaDrop";
import styles from "./MediaLibrary.module.css";
import { initialMediaQuery, MediaBrowser } from "../MediaBrowser/MediaBrowser";
import { MediaDetails } from "../MediaDetails/MediaDetails";
import { MediaUploads } from "../MediaUploads/MediaUploads";

/** The library's address: the kind, paging, search, folder and open asset are all kept in the URL. */
function libraryUrl(
  query: MediaBrowse,
  { view, asset, kind }: { view?: string; asset?: string; kind: AssetKind },
) {
  const next = new URLSearchParams({
    kind,
    page: String(query.page),
    direction: query.direction,
    sort: query.sort,
  });

  if (query.q) {
    next.set("q", query.q);
  }

  if (query.folderId) {
    next.set("folderId", query.folderId);
  }

  if (query.mime && kind !== "document") {
    next.set("mime", query.mime);
  }

  if (view === "list") {
    next.set("view", view);
  }

  if (asset) {
    next.set("asset", asset);
  }

  return `?${next}`;
}

/** The library state read from the URL, and the navigation that writes it back. */
function useLibraryLocation() {
  const params = useSearchParams();
  const {
    view,
    asset,
    kind: requestedKind,
    ...filters
  } = Object.fromEntries(params);
  const kind = AssetKindSchema.catch("all").parse(requestedKind);
  const documents = kind === "document";
  const parsed = MediaBrowseSchema.safeParse(
    documents ? { ...filters, mime: undefined } : filters,
  );
  const query = parsed.success ? parsed.data : initialMediaQuery;
  const assetId = MediaIdSchema.safeParse(asset);

  function setLocation(
    nextQuery: MediaBrowse,
    nextView?: string,
    nextAsset?: string,
    nextKind: AssetKind = kind,
  ) {
    window.history.pushState(
      null,
      "",
      libraryUrl(nextQuery, {
        view: nextView,
        asset: nextAsset,
        kind: nextKind,
      }),
    );
  }

  /** Selecting the file that is already open closes the panel. */
  function toggleAsset(id: string) {
    setLocation(
      query,
      view,
      assetId.success && assetId.data === id ? undefined : id,
    );
  }

  return {
    view,
    kind,
    documents,
    query,
    assetId,
    setLocation,
    toggleAsset,
  };
}

type LibraryLocation = ReturnType<typeof useLibraryLocation>;

export function MediaLibrary({
  canManageFolders,
}: {
  canManageFolders: boolean;
}) {
  const { mutate } = useSWRConfig();
  const text = useTranslations("media");
  const location = useLibraryLocation();
  const [notice, setNotice] = useState("");
  const pickerRef = useRef<HTMLInputElement>(null);
  const [selectMode, setSelectMode] = useState(false);
  const drop = useMediaDrop(selectMode);

  const refresh = () => void mutate(isMediaBrowseKey);

  return (
    <AdminPageLayout
      title={text("library")}
      description={text("libraryDescription")}
      actions={<UploadAction disabled={selectMode} pickerRef={pickerRef} />}
    >
      <div className="grid min-w-0 gap-4">
        <LibraryUploads
          location={location}
          drop={drop}
          pickerRef={pickerRef}
          onUploaded={refresh}
        />
        <LibraryNotice notice={notice} />
        <LibraryBrowser
          location={location}
          drop={drop}
          canManageFolders={canManageFolders}
          pickerRef={pickerRef}
          onSelectionModeChange={(active) => {
            setSelectMode(active);
            drop.reset();
          }}
          renderPanel={(moveAssets) => (
            <LibraryDetailsPanel
              location={location}
              moveAssets={moveAssets}
              onRefresh={refresh}
              onDeleted={() => setNotice(text("deleted"))}
            />
          )}
        />
      </div>
    </AdminPageLayout>
  );
}

function UploadAction({
  disabled,
  pickerRef,
}: {
  disabled: boolean;
  pickerRef: { current: HTMLInputElement | null };
}) {
  const text = useTranslations("media");

  return (
    <AdminButton
      type="button"
      color="primary"
      icon={FaUpload}
      disabled={disabled}
      onClick={() => pickerRef.current?.click()}
    >
      {text("uploadFiles")}
    </AdminButton>
  );
}

function LibraryUploads({
  location,
  drop,
  pickerRef,
  onUploaded,
}: {
  location: LibraryLocation;
  drop: ReturnType<typeof useMediaDrop>;
  pickerRef: { current: HTMLInputElement | null };
  onUploaded: () => void;
}) {
  return (
    <MediaUploads
      integrated
      pickerRef={pickerRef}
      all={location.kind === "all"}
      documents={location.documents}
      folderId={location.query.folderId ?? null}
      droppedFiles={drop.droppedFiles}
      onDroppedFilesHandled={() => drop.setDroppedFiles(null)}
      dropTarget={false}
      onAssetUploaded={onUploaded}
      onUploaded={onUploaded}
    />
  );
}

/** The file grid or list of the library, with its kind control and drop target. */
function LibraryBrowser({
  location,
  drop,
  canManageFolders,
  pickerRef,
  onSelectionModeChange,
  renderPanel,
}: {
  location: LibraryLocation;
  drop: ReturnType<typeof useMediaDrop>;
  canManageFolders: boolean;
  pickerRef: { current: HTMLInputElement | null };
  onSelectionModeChange: (active: boolean) => void;
  renderPanel: (moveAssets: (ids: string[]) => void) => ReactNode;
}) {
  const { view, kind, documents, query, setLocation, toggleAsset, assetId } =
    location;

  return (
    <MediaBrowser
      dropAreaProps={drop.dropAreaProps}
      dropOverlay={drop.dropOverlay}
      library
      canManageFolders={canManageFolders}
      showUploads={false}
      all={kind === "all"}
      documents={documents}
      query={query}
      onQuery={(next) => setLocation(next, view)}
      view={view === "list" ? "list" : "grid"}
      onView={(next) => setLocation(query, next)}
      onAsset={(asset) => toggleAsset(asset.id)}
      activeAssetId={assetId.success ? assetId.data : undefined}
      kindControl={<LibraryKindControl location={location} />}
      onUploadTile={() => pickerRef.current?.click()}
      onSelectionModeChange={onSelectionModeChange}
      renderPanel={({ moveAssets }) => renderPanel(moveAssets)}
    />
  );
}

/** The open file's details dialog; closing it returns the library to its list. */
function LibraryDetailsPanel({
  location,
  moveAssets,
  onRefresh,
  onDeleted,
}: {
  location: LibraryLocation;
  moveAssets: (ids: string[]) => void;
  onRefresh: () => void;
  onDeleted: () => void;
}) {
  const { view, query, assetId, setLocation } = location;

  if (!assetId.success) {
    return null;
  }

  return (
    <MediaDetailsPresentation onClose={() => setLocation(query, view)}>
      <MediaDetails
        id={assetId.data}
        onClose={() => setLocation(query, view)}
        onChange={onRefresh}
        onMove={(id) => moveAssets([id])}
        onDelete={() => {
          onRefresh();
          setLocation(query, view);
          onDeleted();
        }}
      />
    </MediaDetailsPresentation>
  );
}

/** A confirmation of the last library action, such as a deletion. */
function LibraryNotice({ notice }: { notice: string }) {
  if (!notice) {
    return null;
  }

  return (
    <p role="status" className="text-(--text-muted)">
      {notice}
    </p>
  );
}

/** The kind filter (all, images, documents, ...); choosing one resets paging and the mime filter. */
function LibraryKindControl({ location }: { location: LibraryLocation }) {
  const text = useTranslations("media");
  const { kind, query, view, setLocation } = location;

  return (
    <SegmentedControl
      label={text("fileType")}
      value={kind}
      options={AssetKindSchema.options.map((option) => ({
        value: option,
        label: text(`assetKinds.${option}`),
      }))}
      onChangeAction={(tab) =>
        setLocation(
          { ...query, page: 1, mime: undefined },
          view,
          undefined,
          tab,
        )
      }
    />
  );
}

function MediaDetailsPresentation({
  onClose,
  children,
}: {
  onClose: () => void;
  children: ReactNode;
}) {
  const text = useTranslations("media");

  return (
    <AdminFormDialog
      open
      onClose={onClose}
      title={text("details")}
      pending={false}
      className={styles.detailsDialog}
    >
      {children}
    </AdminFormDialog>
  );
}

export function MediaAccessDenied() {
  const text = useTranslations("media");

  return <p role="alert">{text("forbidden")}</p>;
}
