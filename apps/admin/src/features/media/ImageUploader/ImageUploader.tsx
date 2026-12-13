"use client";

import { type DragEvent, useRef, useState } from "react";

import { useTranslations } from "@/lib/i18n/use-translations";
import { safeImageUrl } from "@/lib/security/image-url";
import { AdminButton, Alert } from "@/ui/primitives";

import type { ImageUploaderProps } from "./ImageUploader.types";

const cx = (...values: Array<string | false | undefined>) =>
  values.filter(Boolean).join(" ");

export default function ImageUploader({
  label,
  value,
  onChangeAction,
  uploaderAction,
  disabled,
  className,
}: ImageUploaderProps) {
  const translate = useTranslations();

  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<
    "media.imageOnly" | "media.imageUploadError" | null
  >(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const uploadAvailable = Boolean(uploaderAction);
  const imageURL = value ? safeImageUrl(value.url) : null;

  const handleFiles = async (files: FileList | null) => {
    if (!files?.length || !uploaderAction) {
      return;
    }

    const file = files[0];

    if (!file.type.startsWith("image/")) {
      setError("media.imageOnly");

      return;
    }

    setError(null);
    setUploading(true);

    try {
      onChangeAction(await uploaderAction(file));
    } catch {
      console.error("Image upload failed");
      setError("media.imageUploadError");
    } finally {
      setUploading(false);
      setDragOver(false);
    }
  };

  const unavailable = disabled || uploading || !uploadAvailable;

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();

    if (unavailable) {
      return;
    }

    void handleFiles(event.dataTransfer.files);
  };

  const onDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();

    if (unavailable) {
      return;
    }

    setDragOver(true);
  };

  const onDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragOver(false);
  };

  return (
    <div className={cx("form-control w-full", className)}>
      {label ? (
        <label className="label">
          <span className="label-text">{label}</span>
        </label>
      ) : null}

      <div
        className={cx(
          "border border-dashed rounded-xl p-4 flex flex-col gap-3 items-center justify-center text-sm cursor-pointer transition-colors",
          !dragOver && "bg-(--surface-rail)",
          dragOver && "border-(--accent-solid) bg-(--accent-solid)/5",
          uploading && "opacity-70 cursor-progress",
          !uploadAvailable && "opacity-70 cursor-not-allowed",
        )}
        aria-disabled={unavailable}
        onDrop={onDrop}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onClick={() => !unavailable && inputRef.current?.click()}
      >
        <input
          ref={inputRef}
          type="file"
          aria-label={label ?? translate("media.uploadImage")}
          accept="image/*"
          className="hidden"
          disabled={unavailable}
          onChange={(event) => void handleFiles(event.target.files)}
        />

        {value ? (
          <div className="flex flex-col items-center gap-2 w-full">
            <div className="w-full max-h-48 overflow-hidden rounded-lg border border-(--surface-border) bg-(--surface-subtle)">
              {imageURL ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={imageURL}
                  alt={value.alt ?? ""}
                  className="w-full h-auto object-cover"
                />
              ) : null}
            </div>
            <div className="flex gap-2">
              <AdminButton
                type="button"
                variant="outline"
                color="neutral"
                size="sm"
                disabled={!uploadAvailable}
                onClick={(event) => {
                  event.stopPropagation();
                  inputRef.current?.click();
                }}
              >
                {translate("media.changeImage")}
              </AdminButton>
              <AdminButton
                type="button"
                variant="ghost"
                color="error"
                size="sm"
                onClick={(event) => {
                  event.stopPropagation();
                  onChangeAction(null);
                }}
              >
                {translate("general.actions.remove")}
              </AdminButton>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-1 text-center text-(--text-muted)">
            <span className="font-medium">
              {uploadAvailable
                ? translate("media.dropOrBrowse")
                : translate("media.uploadUnavailable")}
            </span>
            {uploadAvailable ? (
              <span className="text-xs">{translate("media.imageFormats")}</span>
            ) : null}
          </div>
        )}

        {uploading ? (
          <span className="text-xs text-(--text-muted)">
            {translate("media.uploadingImage")}
          </span>
        ) : null}
      </div>

      <Alert
        message={error ? translate(error) : null}
        status="error"
        className="mt-2"
      />
    </div>
  );
}
