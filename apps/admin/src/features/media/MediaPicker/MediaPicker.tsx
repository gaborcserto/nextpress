"use client";

import { useId, useState } from "react";
import { useSWRConfig } from "swr";

import { useTranslations } from "@/lib/i18n/use-translations";
import { TabPanel, TabStrip } from "@/ui/components/TabStrip";
import { AdminButton } from "@/ui/primitives";

import { isMediaBrowseKey } from "../media-browse-key";
import { initialMediaQuery, MediaBrowser } from "../MediaBrowser/MediaBrowser";
import { MediaDialog } from "../MediaDialog";
import { MediaUploads } from "../MediaUploads/MediaUploads";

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
  uploadLabel,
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
  const panelPrefix = useId();
  const libraryId = `${panelPrefix}-library`;
  const uploadId = `${panelPrefix}-upload`;
  const [query, setQuery] = useState(initialMediaQuery);
  const [selected, setSelected] = useState<MediaAsset[]>([]);
  const [view, setView] = useState<"library" | "upload">("library");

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

    const latestAsset = assets.at(-1);

    if (!complete || !latestAsset) {
      return;
    }

    setSelected((current) =>
      limit === 1 ? [latestAsset] : [...current, ...assets].slice(0, limit),
    );
    setQuery(initialMediaQuery);
    setView("library");
  }

  return (
    <MediaDialog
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
      <div className="admin-tab-stack">
        <TabStrip
          label={documents ? text("documents") : text("library")}
          active={view}
          tabs={[
            {
              id: "library",
              panelId: libraryId,
              label: documents ? text("documents") : text("library"),
            },
            {
              id: "upload",
              panelId: uploadId,
              label:
                uploadLabel ??
                (documents ? documentText("upload") : text("upload")),
            },
          ]}
          onSelect={setView}
        />
        <TabPanel
          className="admin-media-dialog-content min-h-64"
          id={libraryId}
          active={view === "library"}
        >
          {view === "library" && (
            <MediaBrowser
              query={query}
              documents={documents}
              all={mixed}
              view={documents ? "list" : "grid"}
              onQuery={setQuery}
              onAsset={toggle}
              selected={selected.map(({ id }) => id)}
              showUploads={false}
            />
          )}
        </TabPanel>
        <TabPanel
          className="admin-media-dialog-content min-h-64"
          id={uploadId}
          active={view === "upload"}
        >
          {view === "upload" && (
            <MediaUploads
              documents={documents}
              all={mixed}
              multiple={limit !== 1}
              onUploaded={handleUpload}
            />
          )}
        </TabPanel>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        {view === "library" && (
          <span role="status">
            {text("selected")} {selected.length} / {limit}
          </span>
        )}
        <div className="ms-auto flex items-center gap-2">
          <AdminButton type="button" variant="ghost" onClick={onCancel}>
            {text("cancel")}
          </AdminButton>
          {view === "library" && (
            <AdminButton
              type="button"
              disabled={!selected.length || selected.length > limit}
              onClick={() => onConfirm(selected)}
            >
              {text("confirm")}
            </AdminButton>
          )}
        </div>
      </div>
    </MediaDialog>
  );
}
