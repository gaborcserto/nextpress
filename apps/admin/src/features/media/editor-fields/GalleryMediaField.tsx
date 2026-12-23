import { maxGalleryImages, type EditorImage } from "@nextpress/shared/media";
import { useMemo, useState } from "react";

import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminButton } from "@/ui/primitives";

import { MediaPicker } from "../MediaPicker/MediaPicker";
import { MediaThumbnail } from "../MediaThumbnail";
import { adminViewerImage, MediaViewer } from "../MediaViewer/MediaViewer";

/** The gallery items the viewer can show, in gallery order. */
function galleryViewerImages(items: readonly EditorImage[]) {
  return items.flatMap((asset) => {
    const image = adminViewerImage(asset);

    return image ? [image] : [];
  });
}

/** Swaps two gallery items; the original list is not changed. */
function moveItem(
  items: readonly EditorImage[],
  index: number,
  target: number,
) {
  const next = [...items];
  [next[index], next[target]] = [next[target], next[index]];

  return next;
}

/** Adds the picked items that are not yet in the gallery, up to the gallery limit. */
function addItems(items: readonly EditorImage[], selected: EditorImage[]) {
  const existing = new Set(items.map(({ id }) => id));

  return [...items, ...selected.filter(({ id }) => !existing.has(id))].slice(
    0,
    maxGalleryImages,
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
  const [pickerOpen, setPickerOpen] = useState(false);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const text = useTranslations("media");
  const viewerImages = useMemo(() => galleryViewerImages(value), [value]);

  return (
    <fieldset className="min-w-0 space-y-3">
      <legend className="font-semibold">{text("gallery")}</legend>
      {value.length === 0 && <p>{text("empty")}</p>}
      <ol className="grid gap-2">
        {value.map((asset, index) => (
          <GalleryItem
            key={asset.id}
            asset={asset}
            index={index}
            count={value.length}
            viewable={viewerImages.findIndex(({ id }) => id === asset.id)}
            readOnly={readOnly}
            disabled={disabled}
            onView={setViewerIndex}
            onMove={(from, to) => onChange(moveItem(value, from, to))}
            onRemove={() => onChange(value.filter(({ id }) => id !== asset.id))}
          />
        ))}
      </ol>
      {!readOnly && (
        <AdminButton
          type="button"
          variant="outline"
          disabled={disabled || value.length >= maxGalleryImages}
          onClick={() => setPickerOpen(true)}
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
      {pickerOpen && (
        <MediaPicker
          mode="images"
          limit={maxGalleryImages - value.length}
          onCancel={() => setPickerOpen(false)}
          onConfirm={(selected) => {
            onChange(addItems(value, selected));
            setPickerOpen(false);
          }}
        />
      )}
    </fieldset>
  );
}

// `viewable` is the item's position in the viewer, or -1 when the viewer cannot show it.
function GalleryItem({
  asset,
  index,
  count,
  viewable,
  readOnly,
  disabled,
  onView,
  onMove,
  onRemove,
}: {
  asset: EditorImage;
  index: number;
  count: number;
  viewable: number;
  readOnly?: boolean;
  disabled?: boolean;
  onView: (index: number) => void;
  onMove: (index: number, target: number) => void;
  onRemove: () => void;
}) {
  const text = useTranslations("media");
  const label = asset.filename ?? asset.id;

  return (
    <li className="grid grid-cols-[4rem_minmax(0,1fr)] items-start gap-2">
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
                // Keep focus on the control that opened the viewer.
                event.currentTarget.focus();
                onView(viewable);
              }}
            >
              {text("viewImage")}
            </AdminButton>
          )}
          {!readOnly && (
            <>
              <GalleryMoveButton
                direction="up"
                label={label}
                disabled={disabled}
                atEdge={index === 0}
                onMove={() => onMove(index, index - 1)}
              />
              <GalleryMoveButton
                direction="down"
                label={label}
                disabled={disabled}
                atEdge={index === count - 1}
                onMove={() => onMove(index, index + 1)}
              />
              <AdminButton
                type="button"
                size="sm"
                variant="ghost"
                aria-label={`${text("remove")} ${label}`}
                disabled={disabled}
                onClick={onRemove}
              >
                {text("remove")}
              </AdminButton>
            </>
          )}
        </div>
      </div>
    </li>
  );
}

// The first and last items cannot move further; the button stays focusable and reports it.
function GalleryMoveButton({
  direction,
  label,
  disabled,
  atEdge,
  onMove,
}: {
  direction: "up" | "down";
  label: string;
  disabled?: boolean;
  atEdge: boolean;
  onMove: () => void;
}) {
  const text = useTranslations("media");

  return (
    <AdminButton
      type="button"
      size="sm"
      variant="ghost"
      aria-label={`${text(direction)} ${label}`}
      disabled={disabled}
      aria-disabled={atEdge || disabled}
      onClick={() => {
        if (!atEdge) {
          onMove();
        }
      }}
    >
      {text(direction)}
    </AdminButton>
  );
}
