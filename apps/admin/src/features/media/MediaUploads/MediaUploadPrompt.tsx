import {
  maxDocumentUploadBytes,
  maxMediaUploadBytes,
  MediaInputMimeSchema,
} from "@nextpress/shared/media";
import { useId, type RefObject } from "react";
import { FaCloudUploadAlt } from "react-icons/fa";
import { FaFileCirclePlus } from "react-icons/fa6";

import { useFormatter, useTranslations } from "@/lib/i18n/use-translations";

import { uploadAccept } from "./media-upload-rules";

/** The drop prompt for a standalone picker: accepted formats, size limit and the browse button. */
export function MediaUploadPrompt({
  documents,
  all,
  multiple,
  singleHint,
  running,
  onBrowse,
}: {
  documents: boolean;
  all: boolean;
  multiple: boolean;
  singleHint?: string;
  running: boolean;
  onBrowse: () => void;
}) {
  const text = useTranslations("media");
  const inputId = useId();
  const formats = useUploadFormats(documents, all);

  return (
    <div className="grid min-w-0 justify-items-center gap-2">
      <span className="grid size-12 place-items-center rounded-full bg-(--surface-subtle) text-(--accent-text)">
        <FaCloudUploadAlt aria-hidden className="size-6" />
      </span>
      <p className="font-semibold text-base">
        {multiple
          ? text("dropFiles")
          : (singleHint ?? text("singleUploadHint"))}
      </p>
      <p
        id={inputId + "-hint"}
        className="text-sm wrap-anywhere text-(--text-muted)"
      >
        {formats}
      </p>
      <button
        type="button"
        className="group inline-flex min-h-11 items-center justify-center rounded-sm px-2 font-semibold text-(--accent-text) transition-colors hover:text-(--accent-solid) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--focus-color) disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none"
        disabled={running}
        aria-describedby={inputId + "-hint"}
        onClick={onBrowse}
      >
        <span className="inline-flex items-center gap-2 border-b border-transparent transition-colors group-hover:border-current group-focus-visible:border-current motion-reduce:transition-none">
          <FaFileCirclePlus aria-hidden="true" className="size-4 shrink-0" />
          {multiple ? text("browseFiles") : text("browseFile")}
        </span>
      </button>
    </div>
  );
}

/** The hidden file input that the browse button and any external picker ref drive. */
export function UploadInput({
  inputRef,
  documents,
  all,
  multiple,
  disabled,
  onFiles,
}: {
  inputRef: RefObject<HTMLInputElement | null>;
  documents: boolean;
  all: boolean;
  multiple: boolean;
  disabled: boolean;
  onFiles: (files: File[]) => void;
}) {
  const text = useTranslations("media");
  const documentText = useTranslations("documents");
  const title = all
    ? text("uploadAssets")
    : documents
      ? documentText("upload")
      : text("upload");

  return (
    <input
      ref={inputRef}
      type="file"
      aria-label={title}
      multiple={multiple}
      accept={uploadAccept(documents, all)}
      disabled={disabled}
      hidden
      onChange={(event) => {
        if (event.currentTarget.files) {
          onFiles(Array.from(event.currentTarget.files));
          event.currentTarget.value = "";
        }
      }}
    />
  );
}

function useUploadFormats(documents: boolean, all: boolean) {
  const { number } = useFormatter();
  const imageFormats = MediaInputMimeSchema.options
    .map((mime) => mime.split("/")[1].toUpperCase())
    .join(", ");
  const imageLimit = `${imageFormats} · ${number(maxMediaUploadBytes / 1024 ** 2, { maximumFractionDigits: 1 })} MiB`;
  const documentLimit = `PDF · ${number(maxDocumentUploadBytes / 1024 ** 2, { maximumFractionDigits: 1 })} MiB`;

  if (documents) {
    return documentLimit;
  }

  return all ? `${imageLimit} / ${documentLimit}` : imageLimit;
}
