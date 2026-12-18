"use client";

import { useRef, useState } from "react";
import { FaCheck, FaXmark } from "react-icons/fa6";
import { useSWRConfig } from "swr";

import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminButton } from "@/ui/primitives";

import { isMediaBrowseKey } from "../media-browse-key";
import { initialMediaQuery, MediaBrowser } from "../MediaBrowser/MediaBrowser";
import { MediaDialog } from "../MediaDialog";
import { MediaUploads } from "../MediaUploads/MediaUploads";
import { useMediaDrop } from "../useMediaDrop";

import type { MediaAsset } from "@nextpress/shared/media";

export function DocumentPicker(
  props: Omit<Parameters<typeof MediaPicker>[0], "documents">,
) {
  return <MediaPicker {...props} documents />;
}

export function MediaPicker({
  onCancel,
  onConfirm,
  limit = 1,
  documents = false,
  mode,
  title,
}: {
  limit?: number;
  documents?: boolean;
  mode?: "images" | "documents" | "mixed";
  title?: string;
  uploadLabel?: string;
  onCancel: () => void;
  onConfirm: (assets: MediaAsset[]) => void;
}) {
  const mixed = mode === "mixed";
  documents = mode === "documents" || documents;
  const text = useTranslations("media");
  const documentText = useTranslations("documents");
  const { mutate } = useSWRConfig();
  const pickerRef = useRef<HTMLInputElement>(null);
  const { droppedFiles, setDroppedFiles, dropAreaProps, dropOverlay } =
    useMediaDrop();
  const [query, setQuery] = useState(initialMediaQuery);
  const [selected, setSelected] = useState<MediaAsset[]>([]);
  const [view, setView] = useState<"grid" | "list">(
    documents ? "list" : "grid",
  );

  function toggle(asset: MediaAsset) {
    setSelected((current) => {
      if (current.some(({ id }) => id === asset.id)) {
        return current.filter(({ id }) => id !== asset.id);
      }

      if (limit === 1) {
        return [asset];
      }

      return current.length < limit ? [...current, asset] : current;
    });
  }

  function handleUpload(assets: MediaAsset[], complete: boolean) {
    void mutate(isMediaBrowseKey);

    if (complete) {
      setSelected((current) =>
        limit === 1
          ? assets.slice(-1)
          : [...current, ...assets].slice(0, limit),
      );
    }
  }

  return (
    <MediaDialog
      className="admin-media-selection-dialog"
      title={
        title ??
        (limit === 1
          ? documents
            ? documentText("choose")
            : text("choose")
          : documents
            ? documentText("chooseMany")
            : text("chooseMany"))
      }
      onClose={onCancel}
    >
      <MediaUploads
        integrated
        droppedFiles={droppedFiles}
        onDroppedFilesHandled={() => setDroppedFiles(null)}
        pickerRef={pickerRef}
        documents={documents}
        all={mixed}
        multiple={limit !== 1}
        folderId={query.folderId ?? null}
        onAssetUploaded={() => void mutate(isMediaBrowseKey)}
        onUploaded={handleUpload}
      />
      <div className="admin-media-dialog-content">
        <MediaBrowser
          dropAreaProps={dropAreaProps}
          dropOverlay={dropOverlay}
          query={query}
          documents={documents}
          all={mixed}
          view={view}
          onView={setView}
          onQuery={setQuery}
          onAsset={toggle}
          selected={selected.map(({ id }) => id)}
          onUploadTile={() => pickerRef.current?.click()}
          showUploads={false}
        />
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <span role="status">
          {text("selected")} {selected.length} / {limit}
        </span>
        <div className="ms-auto flex items-center gap-2">
          <AdminButton
            type="button"
            variant="ghost"
            icon={FaXmark}
            onClick={onCancel}
          >
            {text("cancel")}
          </AdminButton>
          <AdminButton
            type="button"
            color="primary"
            icon={FaCheck}
            disabled={!selected.length || selected.length > limit}
            onClick={() => onConfirm(selected)}
          >
            {text("confirm")}
          </AdminButton>
        </div>
      </div>
    </MediaDialog>
  );
}
