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
import { AdminButton } from "@/ui/primitives";
import { AdminFormDialog } from "@/ui/primitives/AdminDialogHeader/AdminFormDialog";
import { AdminPageLayout } from "@/ui/shell/AdminPageLayout";

import { isMediaBrowseKey } from "../media-browse-key";
import { useMediaDrop } from "../useMediaDrop";
import { useSegmentIndicator } from "../useSegmentIndicator";
import styles from "./MediaLibrary.module.css";
import { initialMediaQuery, MediaBrowser } from "../MediaBrowser/MediaBrowser";
import { MediaDetails } from "../MediaDetails/MediaDetails";
import { MediaUploads } from "../MediaUploads/MediaUploads";

/** One file-type control: All, Media and Documents share the same URL state. */
function FileTypeControl({
  active,
  onSelect,
}: {
  active: AssetKind;
  onSelect: (kind: AssetKind) => void;
}) {
  const text = useTranslations("media");
  const segmentsRef = useSegmentIndicator(active);

  return (
    <div
      ref={segmentsRef}
      className={styles.segmented}
      role="group"
      aria-label={text("fileType")}
    >
      {AssetKindSchema.options.map((kind) => (
        <button
          key={kind}
          type="button"
          className={styles.segment}
          aria-pressed={kind === active}
          onClick={() => onSelect(kind)}
        >
          {text(`assetKinds.${kind}`)}
        </button>
      ))}
    </div>
  );
}

export function MediaLibrary({
  canManageFolders,
}: {
  canManageFolders: boolean;
}) {
  const params = useSearchParams();
  const { mutate } = useSWRConfig();
  const text = useTranslations("media");
  const [notice, setNotice] = useState("");
  const pickerRef = useRef<HTMLInputElement>(null);
  const [selectMode, setSelectMode] = useState(false);
  const { droppedFiles, setDroppedFiles, reset, dropAreaProps, dropOverlay } =
    useMediaDrop(selectMode);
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
    query: MediaBrowse,
    view?: string,
    asset?: string,
    nextKind: AssetKind = kind,
  ) {
    const next = new URLSearchParams({
      kind: nextKind,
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

    if (query.mime && nextKind !== "document") {
      next.set("mime", query.mime);
    }

    if (view === "list") {
      next.set("view", view);
    }

    if (asset) {
      next.set("asset", asset);
    }

    window.history.pushState(null, "", `?${next}`);
  }

  function refresh() {
    void mutate(isMediaBrowseKey);
  }

  /** Selecting the file that is already open closes the panel. */
  function toggleAsset(id: string) {
    setLocation(
      query,
      view,
      assetId.success && assetId.data === id ? undefined : id,
    );
  }

  return (
    <AdminPageLayout
      title={text("library")}
      description={text("libraryDescription")}
      actions={
        <AdminButton
          type="button"
          color="primary"
          icon={FaUpload}
          disabled={selectMode}
          onClick={() => pickerRef.current?.click()}
        >
          {text("uploadFiles")}
        </AdminButton>
      }
    >
      <div className="grid min-w-0 gap-4">
        <MediaUploads
          integrated
          pickerRef={pickerRef}
          all={kind === "all"}
          documents={documents}
          folderId={query.folderId ?? null}
          droppedFiles={droppedFiles}
          onDroppedFilesHandled={() => setDroppedFiles(null)}
          dropTarget={false}
          onAssetUploaded={refresh}
          onUploaded={refresh}
        />
        {notice && (
          <p role="status" className="text-(--text-muted)">
            {notice}
          </p>
        )}
        <MediaBrowser
          dropAreaProps={dropAreaProps}
          dropOverlay={dropOverlay}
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
          kindControl={
            <FileTypeControl
              active={kind}
              onSelect={(tab) =>
                setLocation(
                  { ...query, page: 1, mime: undefined },
                  view,
                  undefined,
                  tab,
                )
              }
            />
          }
          onUploadTile={() => pickerRef.current?.click()}
          onSelectionModeChange={(active) => {
            setSelectMode(active);
            reset();
          }}
          renderPanel={({ moveAssets }) =>
            assetId.success ? (
              <MediaDetailsPresentation
                onClose={() => setLocation(query, view)}
              >
                <MediaDetails
                  id={assetId.data}
                  onClose={() => setLocation(query, view)}
                  onChange={refresh}
                  onMove={(id) => moveAssets([id])}
                  onDelete={() => {
                    refresh();
                    setLocation(query, view);
                    setNotice(text("deleted"));
                  }}
                />
              </MediaDetailsPresentation>
            ) : null
          }
        />
      </div>
    </AdminPageLayout>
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
