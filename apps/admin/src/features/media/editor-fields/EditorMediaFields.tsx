import { type EditorImage } from "@nextpress/shared/media";
import { useEffect, useId, useRef, useState } from "react";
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

export { GalleryMediaField } from "./GalleryMediaField";

type AltStatusValue = "idle" | "saving" | "saved" | "failed";
type CoverValue = EditorImage | null | undefined;

export function CoverMediaField({
  value,
  onChange,
  readOnly,
  disabled,
}: {
  value: CoverValue;
  onChange: (asset: EditorImage | null) => void;
  readOnly?: boolean;
  disabled?: boolean;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const text = useTranslations("media");
  const locked = Boolean(disabled || readOnly);
  const viewerImage = value ? adminViewerImage(value) : null;

  return (
    <fieldset className={styles.cover}>
      <legend className="sr-only">{text("cover")}</legend>
      {value && (
        <SelectedCover
          value={value}
          readOnly={readOnly}
          locked={locked}
          onView={() => setViewerIndex(0)}
          onRemove={() => onChange(null)}
          onAltSaved={(alt) => onChange({ ...value, alt })}
        />
      )}
      {value?.width != null && value.width < COVER_DISPLAY_WIDTH && (
        // Covers narrower than the display width would look soft, so the editor is told.
        <p className={styles.attention}>
          <FaExclamationTriangle size={14} aria-hidden="true" />
          {text("coverTooSmall")}
        </p>
      )}
      {!readOnly && (
        <CoverActions
          value={value}
          disabled={disabled}
          locked={locked}
          onChoose={() => setPickerOpen(true)}
          onChange={onChange}
        />
      )}
      <MediaViewer
        images={viewerImage ? [viewerImage] : []}
        index={viewerIndex}
        onIndexChange={setViewerIndex}
        onClose={() => setViewerIndex(null)}
      />
      {pickerOpen && (
        <MediaPicker
          mode="images"
          onCancel={() => setPickerOpen(false)}
          onConfirm={([asset]) => {
            // An empty choice keeps the picker open.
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

/** The chosen cover: its preview (which opens the viewer), name, size, remove action and alt text. */
function SelectedCover({
  value,
  readOnly,
  locked,
  onView,
  onRemove,
  onAltSaved,
}: {
  value: EditorImage;
  readOnly?: boolean;
  locked: boolean;
  onView: () => void;
  onRemove: () => void;
  onAltSaved: (alt: string) => void;
}) {
  const text = useTranslations("media");

  return (
    <div className={styles.selectedCover}>
      <div className={styles.preview}>
        <CoverPreview value={value} onView={onView} />
        {!readOnly && (
          <RowActionButtons
            label={text("cover")}
            actions={[
              {
                key: "delete",
                label: text("removeReference"),
                danger: true,
                disabled: locked,
                onSelectAction: onRemove,
              },
            ]}
          />
        )}
      </div>
      <CoverAltText
        key={value.id}
        asset={value}
        disabled={locked}
        onSavedAction={onAltSaved}
      />
    </div>
  );
}

function CoverPreview({
  value,
  onView,
}: {
  value: EditorImage;
  onView: () => void;
}) {
  const text = useTranslations("media");

  return (
    <>
      <button
        type="button"
        className={styles.previewButton}
        aria-label={`${text("viewImage")} ${value.filename ?? ""}`.trim()}
        onClick={onView}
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
    </>
  );
}

/** Upload (when the cover is not disabled) and the library picker for choosing a cover. */
function CoverActions({
  value,
  disabled,
  locked,
  onChoose,
  onChange,
}: {
  value: CoverValue;
  disabled?: boolean;
  locked: boolean;
  onChoose: () => void;
  onChange: (asset: EditorImage | null) => void;
}) {
  const text = useTranslations("media");

  return (
    <>
      {!disabled && (
        <MediaUploads
          multiple={false}
          singleHint={value ? text("coverReplaceHint") : text("coverDropHint")}
          onUploaded={([asset]) => onChange(asset)}
        />
      )}
      <div className={styles.actions}>
        <AdminButton
          type="button"
          fullWidth
          disabled={locked}
          onClick={onChoose}
        >
          <FaImages size={16} aria-hidden="true" />
          {text("chooseFromLibrary")}
        </AdminButton>
      </div>
    </>
  );
}

/** Saves the alt text when its field loses focus, unless it is unchanged. */
function useAltSave(asset: EditorImage, onSavedAction: (alt: string) => void) {
  const active = useRef(true);
  const [draft, setDraft] = useState(asset.alt ?? "");
  const [status, setStatus] = useState<AltStatusValue>("idle");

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

  return { draft, setDraft, setStatus, status, save };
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
  const alt = useAltSave(asset, onSavedAction);

  return (
    <div className={styles.altField}>
      <label htmlFor={inputId} className="label">
        <span className="label-text text-sm">{text("alt")}</span>
      </label>
      <Input
        id={inputId}
        fullWidth
        value={alt.draft}
        disabled={disabled || alt.status === "saving"}
        placeholder={text("altPlaceholder")}
        onChange={(event) => {
          alt.setDraft(event.target.value);
          alt.setStatus("idle");
        }}
        onBlur={() => void alt.save()}
      />
      <AltStatus status={alt.status} />
    </div>
  );
}

function AltStatus({ status }: { status: AltStatusValue }) {
  const text = useTranslations("media");

  if (status === "saving") {
    return (
      <p role="status" className={styles.altStatus}>
        {text("altSaving")}
      </p>
    );
  }

  if (status === "saved") {
    return (
      <p role="status" className={styles.altStatus}>
        {text("altSaved")}
      </p>
    );
  }

  if (status === "failed") {
    return (
      <p role="alert" className={styles.altError}>
        {text("altSaveError")}
      </p>
    );
  }

  return null;
}
