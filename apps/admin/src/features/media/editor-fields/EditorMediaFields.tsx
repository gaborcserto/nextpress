"use client";

import { maxGalleryImages, type EditorImage } from "@nextpress/shared/media";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { FaExclamationTriangle, FaImages } from "react-icons/fa";

import { useTranslations } from "@/lib/i18n/use-translations";
import { RowActionButtons } from "@/ui/components/RowActionsMenu";
import { AdminButton, Input } from "@/ui/primitives";

import { MediaPicker } from "../MediaPicker/MediaPicker";
import { MediaThumbnail } from "../MediaThumbnail";
import { saveCoverAltText } from "./cover-alt.client";
import { COVER_DISPLAY_WIDTH } from "./cover.constants";
import styles from "./EditorMediaFields.module.css";
import { MediaUploads } from "../MediaUploads/MediaUploads";
import { adminViewerImage, MediaViewer } from "../MediaViewer/MediaViewer";

export function CoverMediaField({
  value,
  onChange,
  readOnly,
  disabled,
}: {
  value: EditorImage | null | undefined;
  onChange: (asset: EditorImage | null) => void;
  readOnly?: boolean;
  disabled?: boolean;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const text = useTranslations("media");
  const viewerImage = value ? adminViewerImage(value) : null;
  const viewerImages = viewerImage ? [viewerImage] : [];
  const tooSmall = value?.width != null && value.width < COVER_DISPLAY_WIDTH;
  const locked = Boolean(disabled || readOnly);

  return (
    <fieldset className={styles.cover}>
      <legend className="sr-only">{text("cover")}</legend>
      {value && (
        <div className={styles.selectedCover}>
          <div className={styles.preview}>
            <button
              type="button"
              className={styles.previewButton}
              aria-label={`${text("viewImage")} ${value.filename ?? ""}`.trim()}
              onClick={() => setViewerIndex(0)}
            >
              <MediaThumbnail asset={value} />
            </button>
            <div className="min-w-0">
              <p className={styles.fileName}>{value.filename ?? value.id}</p>
              {value.width && value.height && (
                <p className={styles.dimensions}>
                  {value.width} × {value.height} px
                </p>
              )}
            </div>
            {!readOnly && (
              <RowActionButtons
                label={text("cover")}
                actions={[
                  {
                    key: "delete",
                    label: text("removeReference"),
                    danger: true,
                    disabled: locked,
                    onSelectAction: () => onChange(null),
                  },
                ]}
              />
            )}
          </div>
          <CoverAltText
            key={value.id}
            asset={value}
            disabled={locked}
            onSavedAction={(alt) => onChange({ ...value, alt })}
          />
        </div>
      )}
      {value && tooSmall && (
        <p className={styles.attention}>
          <FaExclamationTriangle size={14} aria-hidden="true" />
          {text("coverTooSmall")}
        </p>
      )}
      {!readOnly && (
        <>
          {!disabled && (
            <MediaUploads
              multiple={false}
              singleHint={
                value ? text("coverReplaceHint") : text("coverDropHint")
              }
              onUploaded={([asset]) => onChange(asset)}
            />
          )}
          <div className={styles.actions}>
            <AdminButton
              type="button"
              fullWidth
              disabled={locked}
              onClick={() => setPickerOpen(true)}
            >
              <FaImages size={16} aria-hidden="true" />
              {text("chooseFromLibrary")}
            </AdminButton>
          </div>
        </>
      )}
      <MediaViewer
        images={viewerImages}
        index={viewerIndex}
        onIndexChange={setViewerIndex}
        onClose={() => setViewerIndex(null)}
      />
      {pickerOpen && (
        <MediaPicker
          mode="images"
          onCancel={() => setPickerOpen(false)}
          onConfirm={([asset]) => {
            if (asset) {
              onChange(asset);
              setPickerOpen(false);
            }
          }}
        />
      )}
    </fieldset>
  );
}

/** Alt text is stored on the media record, so it saves when the field loses focus. */
function CoverAltText({
  asset,
  disabled,
  onSavedAction,
}: {
  asset: EditorImage;
  disabled: boolean;
  onSavedAction: (alt: string) => void;
}) {
  const text = useTranslations("media");
  const inputId = useId();
  const active = useRef(true);
  const [draft, setDraft] = useState(asset.alt ?? "");
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "failed">(
    "idle",
  );

  useEffect(() => {
    active.current = true;

    return () => {
      active.current = false;
    };
  }, []);

  async function save() {
    if (draft.trim() === (asset.alt ?? "").trim()) {
      return;
    }

    setStatus("saving");

    try {
      const alt = await saveCoverAltText(asset.id, draft);

      if (active.current) {
        onSavedAction(alt ?? "");
        setStatus("saved");
      }
    } catch {
      if (active.current) {
        setStatus("failed");
      }
    }
  }

  return (
    <div className={styles.altField}>
      <label htmlFor={inputId} className="label">
        <span className="label-text text-sm">{text("alt")}</span>
      </label>
      <Input
        id={inputId}
        fullWidth
        value={draft}
        disabled={disabled || status === "saving"}
        placeholder={text("altPlaceholder")}
        onChange={(event) => {
          setDraft(event.target.value);
          setStatus("idle");
        }}
        onBlur={() => void save()}
      />
      {status === "saving" && (
        <p role="status" className={styles.altStatus}>
          {text("altSaving")}
        </p>
      )}
      {status === "saved" && (
        <p role="status" className={styles.altStatus}>
          {text("altSaved")}
        </p>
      )}
      {status === "failed" && (
        <p role="alert" className={styles.altError}>
          {text("altSaveError")}
        </p>
      )}
    </div>
  );
}

export function GalleryMediaField({
  value,
  onChange,
  readOnly,
  disabled,
}: {
  value: readonly EditorImage[];
  onChange: (assets: EditorImage[]) => void;
  readOnly?: boolean;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const text = useTranslations("media");
  const viewerImages = useMemo(
    () =>
      value.flatMap((asset) => {
        const image = adminViewerImage(asset);

        return image ? [image] : [];
      }),
    [value],
  );

  function move(index: number, target: number) {
    const next = [...value];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  }

  function add(selected: EditorImage[]) {
    const existing = new Set(value.map(({ id }) => id));
    onChange(
      [...value, ...selected.filter(({ id }) => !existing.has(id))].slice(
        0,
        maxGalleryImages,
      ),
    );
    setOpen(false);
  }

  return (
    <fieldset className="min-w-0 space-y-3">
      <legend className="font-semibold">{text("gallery")}</legend>
      {value.length === 0 && <p>{text("empty")}</p>}
      <ol className="grid gap-2">
        {value.map((asset, index) => {
          const label = asset.filename ?? asset.id;
          const viewable = viewerImages.findIndex(({ id }) => id === asset.id);

          return (
            <li
              key={asset.id}
              className="grid grid-cols-[4rem_minmax(0,1fr)] items-start gap-2"
            >
              <MediaThumbnail asset={asset} />
              <div className="min-w-0 wrap-anywhere">
                <p>{label}</p>
                <div className="flex flex-wrap gap-1">
                  {viewable >= 0 && (
                    <AdminButton
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-label={`${text("viewImage")} ${label}`}
                      onClick={(event) => {
                        event.currentTarget.focus();
                        setViewerIndex(viewable);
                      }}
                    >
                      {text("viewImage")}
                    </AdminButton>
                  )}
                  {!readOnly && (
                    <>
                      <AdminButton
                        type="button"
                        size="sm"
                        variant="ghost"
                        aria-label={`${text("up")} ${label}`}
                        disabled={disabled}
                        aria-disabled={index === 0 || disabled}
                        onClick={() => {
                          if (index > 0) {
                            move(index, index - 1);
                          }
                        }}
                      >
                        {text("up")}
                      </AdminButton>
                      <AdminButton
                        type="button"
                        size="sm"
                        variant="ghost"
                        aria-label={`${text("down")} ${label}`}
                        disabled={disabled}
                        aria-disabled={index === value.length - 1 || disabled}
                        onClick={() => {
                          if (index < value.length - 1) {
                            move(index, index + 1);
                          }
                        }}
                      >
                        {text("down")}
                      </AdminButton>
                      <AdminButton
                        type="button"
                        size="sm"
                        variant="ghost"
                        aria-label={`${text("remove")} ${label}`}
                        disabled={disabled}
                        onClick={() =>
                          onChange(value.filter(({ id }) => id !== asset.id))
                        }
                      >
                        {text("remove")}
                      </AdminButton>
                    </>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      {!readOnly && (
        <AdminButton
          type="button"
          variant="outline"
          disabled={disabled || value.length >= maxGalleryImages}
          onClick={() => setOpen(true)}
        >
          {text("chooseMany")}
        </AdminButton>
      )}
      <MediaViewer
        images={viewerImages}
        index={viewerIndex}
        onIndexChange={setViewerIndex}
        onClose={() => setViewerIndex(null)}
      />
      {open && (
        <MediaPicker
          mode="images"
          limit={maxGalleryImages - value.length}
          onCancel={() => setOpen(false)}
          onConfirm={add}
        />
      )}
    </fieldset>
  );
}
