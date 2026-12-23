import {
  documentMime,
  type MediaDetails as Asset,
} from "@nextpress/shared/media";
import { useEffect, useId, useRef } from "react";
import { FaEye, FaTimes } from "react-icons/fa";

import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminButton, AdminIconButton } from "@/ui/primitives";

import styles from "./MediaDetails.module.css";
import { MediaThumbnail } from "../MediaThumbnail";
import { MetadataFields } from "./MetadataFields";
import { MetadataFooter } from "./MetadataFooter";
import { MetadataInfo } from "./MetadataInfo";
import { MetadataUsage } from "./MetadataUsage";
import {
  useMetadataActions,
  useMetadataState,
  type MetadataState,
} from "./use-metadata-form";
import { adminViewerImage, MediaViewer } from "../MediaViewer/MediaViewer";

/** The editable record: the preview and its facts, the fields, and the actions that save, copy, move, use or delete it. */
export function MetadataForm({
  asset: initial,
  endpoint,
  onChange,
  onClose,
  onDelete,
  onMove,
  onUse,
}: {
  asset: Asset;
  endpoint: string;
  onChange: () => void;
  onClose: () => void;
  onDelete: () => void;
  onMove?: (id: string) => void;
  onUse?: (asset: Asset) => void;
}) {
  const documents = initial.mime === documentMime;
  const formId = useId();
  const state = useMetadataState(initial);
  const actions = useMetadataActions({
    state,
    endpoint,
    documents,
    onChange,
    onDelete,
  });

  return (
    <>
      <MetadataHeader onClose={onClose} />
      <MetadataBody
        state={state}
        actions={actions}
        documents={documents}
        formId={formId}
      />
      <MetadataFooter
        state={state}
        actions={actions}
        formId={formId}
        onClose={onClose}
        onUse={onUse}
        onMove={onMove}
        documents={documents}
      />
    </>
  );
}

/** The scrollable preview column and the editable fields. */
function MetadataBody({
  state,
  actions,
  documents,
  formId,
}: {
  state: MetadataState;
  actions: ReturnType<typeof useMetadataActions>;
  documents: boolean;
  formId: string;
}) {
  return (
    <div className={styles.scroll}>
      <div className={styles.preview}>
        <MetadataPreview
          asset={state.asset}
          documents={documents}
          showGif={state.showGif}
          onCopy={actions.copy}
        />
        <MetadataUsage asset={state.asset} />
        <MetadataViewerControls state={state} documents={documents} />
      </div>
      <MetadataFields
        state={state}
        actions={actions}
        documents={documents}
        formId={formId}
      />
    </div>
  );
}

/** The dialog heading (focused when the form opens) and the close button. */
function MetadataHeader({ onClose }: { onClose: () => void }) {
  const text = useTranslations("media");
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <header className={styles.header}>
      <div className="min-w-0">
        <h2
          ref={headingRef}
          tabIndex={-1}
          className={`${styles.title} wrap-anywhere`}
        >
          {text("details")}
        </h2>
      </div>
      <AdminIconButton
        icon={FaTimes}
        variant="ghost"
        size="sm"
        aria-label={text("closeDetails")}
        title={text("closeDetails")}
        onClick={onClose}
      />
    </header>
  );
}

/** The thumbnail, or a download link for a document, with the file's name and facts. */
function MetadataPreview({
  asset,
  documents,
  showGif,
  onCopy,
}: {
  asset: Asset;
  documents: boolean;
  showGif: boolean;
  onCopy: (value: string, label: string) => Promise<void>;
}) {
  const text = useTranslations("media");

  return (
    <>
      {documents ? (
        <a className={styles.link} href={`/api/media/${asset.id}`}>
          {text("download")}
        </a>
      ) : (
        <MediaThumbnail asset={asset} showGif={showGif} />
      )}
      <MetadataInfo asset={asset} documents={documents} onCopy={onCopy} />
    </>
  );
}

/** Opens the full-size viewer for an image, and toggles the animated original for a GIF. */
function MetadataViewerControls({
  state,
  documents,
}: {
  state: MetadataState;
  documents: boolean;
}) {
  const text = useTranslations("media");
  const viewerImage = documents ? null : adminViewerImage(state.asset);

  return (
    <>
      {viewerImage && (
        <>
          <AdminButton
            type="button"
            icon={FaEye}
            className="w-full"
            onClick={(event) => {
              event.currentTarget.focus();
              state.setViewing(true);
            }}
          >
            {text("viewImage")}
          </AdminButton>
          <MediaViewer
            images={[viewerImage]}
            index={state.viewing ? 0 : null}
            onIndexChange={() => {}}
            onClose={() => state.setViewing(false)}
          />
        </>
      )}
      {state.asset.mime === "image/gif" && (
        <AdminButton
          type="button"
          variant="outline"
          size="sm"
          onClick={() => state.setShowGif(!state.showGif)}
        >
          {state.showGif ? text("hideGif") : text("showGif")}
        </AdminButton>
      )}
    </>
  );
}
