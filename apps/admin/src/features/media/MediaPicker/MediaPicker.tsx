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
  const isDocuments = mode === "documents" || documents;
  const text = useTranslations("media");
  const documentText = useTranslations("documents");
  const picker = usePickerState({ limit, documents: isDocuments });

  return (
    <MediaDialog
      className="admin-media-selection-dialog"
      title={
        title ??
        pickerTitle({ limit, documents: isDocuments, text, documentText })
      }
      onClose={onCancel}
    >
      <PickerUploads
        picker={picker}
        limit={limit}
        documents={isDocuments}
        mixed={mixed}
      />
      <div className="admin-media-dialog-content">
        <PickerBrowser picker={picker} documents={isDocuments} mixed={mixed} />
      </div>
      <PickerFooter
        selectedCount={picker.selected.length}
        limit={limit}
        onCancel={onCancel}
        onConfirm={() => onConfirm(picker.selected)}
      />
    </MediaDialog>
  );
}

/** Selection, browsing state and the upload hand-off for the picker dialog. */
function usePickerState({
  limit,
  documents,
}: {
  limit: number;
  documents: boolean;
}) {
  const { mutate } = useSWRConfig();
  const pickerRef = useRef<HTMLInputElement>(null);
  const drop = useMediaDrop();
  const [query, setQuery] = useState(initialMediaQuery);
  const [selected, setSelected] = useState<MediaAsset[]>([]);
  const [view, setView] = useState<"grid" | "list">(
    documents ? "list" : "grid",
  );

  function toggle(asset: MediaAsset) {
    setSelected((current) => toggleSelection(current, asset, limit));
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

  return {
    pickerRef,
    drop,
    query,
    setQuery,
    selected,
    toggle,
    view,
    setView,
    handleUpload,
    refresh: () => void mutate(isMediaBrowseKey),
  };
}

type PickerState = ReturnType<typeof usePickerState>;

function PickerUploads({
  picker,
  limit,
  documents,
  mixed,
}: {
  picker: PickerState;
  limit: number;
  documents: boolean;
  mixed: boolean;
}) {
  return (
    <MediaUploads
      integrated
      droppedFiles={picker.drop.droppedFiles}
      onDroppedFilesHandled={() => picker.drop.setDroppedFiles(null)}
      pickerRef={picker.pickerRef}
      documents={documents}
      all={mixed}
      multiple={limit !== 1}
      folderId={picker.query.folderId ?? null}
      onAssetUploaded={picker.refresh}
      onUploaded={picker.handleUpload}
    />
  );
}

function PickerBrowser({
  picker,
  documents,
  mixed,
}: {
  picker: PickerState;
  documents: boolean;
  mixed: boolean;
}) {
  return (
    <MediaBrowser
      dropAreaProps={picker.drop.dropAreaProps}
      dropOverlay={picker.drop.dropOverlay}
      query={picker.query}
      documents={documents}
      all={mixed}
      view={picker.view}
      onView={picker.setView}
      onQuery={picker.setQuery}
      onAsset={picker.toggle}
      selected={picker.selected.map(({ id }) => id)}
      onUploadTile={() => picker.pickerRef.current?.click()}
      showUploads={false}
    />
  );
}

/** Choosing one item replaces the selection; with a limit, extra items are ignored once it is full. */
function toggleSelection(
  current: MediaAsset[],
  asset: MediaAsset,
  limit: number,
) {
  if (current.some(({ id }) => id === asset.id)) {
    return current.filter(({ id }) => id !== asset.id);
  }

  if (limit === 1) {
    return [asset];
  }

  return current.length < limit ? [...current, asset] : current;
}

function pickerTitle({
  limit,
  documents,
  text,
  documentText,
}: {
  limit: number;
  documents: boolean;
  text: (key: "choose" | "chooseMany") => string;
  documentText: (key: "choose" | "chooseMany") => string;
}) {
  const translate = documents ? documentText : text;

  return limit === 1 ? translate("choose") : translate("chooseMany");
}

function PickerFooter({
  selectedCount,
  limit,
  onCancel,
  onConfirm,
}: {
  selectedCount: number;
  limit: number;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const text = useTranslations("media");

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
      <span role="status">
        {text("selected")} {selectedCount} / {limit}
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
          disabled={!selectedCount || selectedCount > limit}
          onClick={onConfirm}
        >
          {text("confirm")}
        </AdminButton>
      </div>
    </div>
  );
}
