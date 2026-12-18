"use client";

import { unsupportedMediaAnimationIssue } from "@nextpress/shared/api-contracts";
import {
  documentMime,
  DocumentFilenameSchema,
  maxDocumentUploadBytes,
  maxMediaUploadBytes,
  MediaInputMimeSchema,
  type MediaAsset,
} from "@nextpress/shared/media";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type RefObject,
} from "react";
import { FaCloudUploadAlt } from "react-icons/fa";
import { FaFileCirclePlus } from "react-icons/fa6";

import { ApiRequestError } from "@/lib/api/client";
import { useFormatter, useTranslations } from "@/lib/i18n/use-translations";
import { AdminButton } from "@/ui/primitives";
import { showToast } from "@/ui/utils";

import { uploadMediaFile } from "./media-upload.client";
import { UploadThumbnail } from "./UploadThumbnail";

type Upload = {
  id: number;
  file: File;
  status:
    | "queued"
    | "uploading"
    | "uploaded"
    | "invalidFile"
    | typeof unsupportedMediaAnimationIssue
    | "failedUpload"
    | "cancelled";
};
const batchLimit = 12;

export function MediaUploads({
  onUploaded,
  onAssetUploaded,
  documents = false,
  all = false,
  multiple = true,
  folderId = null,
  droppedFiles = null,
  onDroppedFilesHandled,
  dropTarget = true,
  singleHint,
  pickerRef,
  integrated = false,
}: {
  onUploaded: (assets: MediaAsset[], complete: boolean) => void;
  onAssetUploaded?: (asset: MediaAsset) => void;
  documents?: boolean;
  all?: boolean;
  multiple?: boolean;
  folderId?: string | null;
  droppedFiles?: File[] | null;
  onDroppedFilesHandled?: () => void;
  dropTarget?: boolean;
  singleHint?: string;
  pickerRef?: RefObject<HTMLInputElement | null>;
  integrated?: boolean;
}) {
  const text = useTranslations("media");
  const translate = useTranslations();
  const documentText = useTranslations("documents");
  const { number } = useFormatter();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const title = all
    ? text("uploadAssets")
    : documents
      ? documentText("upload")
      : text("upload");
  const limit = multiple ? batchLimit : 1;
  const imageTypes = MediaInputMimeSchema.options.join(",");
  const accept = documents
    ? documentMime
    : [imageTypes, ...(all ? [documentMime] : [])].join(",");

  const imageFormats = MediaInputMimeSchema.options
    .map((mime) => mime.split("/")[1].toUpperCase())
    .join(", ");
  const imageLimit = `${imageFormats} · ${number(maxMediaUploadBytes / 1024 ** 2, { maximumFractionDigits: 1 })} MiB`;
  const documentLimit = `PDF · ${number(maxDocumentUploadBytes / 1024 ** 2, { maximumFractionDigits: 1 })} MiB`;
  const formats = documents
    ? documentLimit
    : all
      ? `${imageLimit} / ${documentLimit}`
      : imageLimit;

  const sequence = useRef(0);
  const busy = useRef(false);
  const stop = useRef(false);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [running, setRunning] = useState(false);
  const [tooMany, setTooMany] = useState(false);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    stop.current = false;

    return () => {
      stop.current = true;
    };
  }, []);

  const run = useCallback(
    async (batch: Upload[]) => {
      if (!batch.length || busy.current) {
        return;
      }

      busy.current = true;
      stop.current = false;
      setRunning(true);
      const uploaded: MediaAsset[] = [];
      let completed = 0;

      const progress = () =>
        text("uploadBatchProgress", { completed, total: batch.length });
      const toast = showToast(progress(), "loading");

      function setStatus(id: number, status: Upload["status"]) {
        setUploads((previous) =>
          previous.map((item) => (item.id === id ? { ...item, status } : item)),
        );
      }

      try {
        for (const item of batch) {
          if (stop.current) {
            setStatus(item.id, "cancelled");
            completed++;
            toast(progress(), "loading");
            continue;
          }

          const isDocument =
            documents || (all && item.file.type === documentMime);

          if (
            isDocument
              ? item.file.size > maxDocumentUploadBytes ||
                item.file.type !== documentMime ||
                !DocumentFilenameSchema.safeParse(item.file.name).success
              : item.file.size > maxMediaUploadBytes ||
                !MediaInputMimeSchema.safeParse(item.file.type).success
          ) {
            setStatus(item.id, "invalidFile");
            completed++;
            toast(progress(), "loading");
            continue;
          }

          setStatus(item.id, "uploading");

          let asset: MediaAsset | undefined;

          try {
            asset = await uploadMediaFile(item.file, isDocument, folderId);
            uploaded.push(asset);
            setStatus(item.id, "uploaded");
          } catch (error) {
            setStatus(
              item.id,
              error instanceof ApiRequestError &&
                error.status === 400 &&
                error.issueCode === unsupportedMediaAnimationIssue
                ? unsupportedMediaAnimationIssue
                : "failedUpload",
            );
          }

          if (asset) {
            onAssetUploaded?.(asset);
          }

          completed++;
          toast(progress(), "loading");
        }
      } finally {
        busy.current = false;
        setRunning(false);

        const values = { count: uploaded.length, total: batch.length };
        toast(
          uploaded.length === batch.length
            ? text("uploadBatchSuccess", values)
            : uploaded.length
              ? text("uploadBatchPartial", values)
              : text("uploadBatchFailure", values),
          uploaded.length === batch.length ? "success" : "error",
        );

        if (uploaded.length) {
          onUploaded(uploaded, uploaded.length === batch.length);
        }
      }
    },
    [all, documents, folderId, onAssetUploaded, onUploaded, text],
  );

  const select = useCallback(
    (files: readonly File[]) => {
      if (busy.current || files.length === 0) {
        return;
      }

      setTooMany(files.length > limit);

      if (files.length > limit) {
        return;
      }

      const batch = files.map((file): Upload => ({
        id: sequence.current++,
        file,
        status: "queued",
      }));
      setUploads(batch);
      void run(batch);
    },
    [limit, run],
  );

  useEffect(() => {
    if (droppedFiles) {
      select(droppedFiles);
      onDroppedFilesHandled?.();
    }
  }, [droppedFiles, onDroppedFilesHandled, select]);

  return (
    <section
      hidden={
        integrated &&
        !tooMany &&
        !uploads.some(
          ({ status }) =>
            status === "invalidFile" ||
            status === "failedUpload" ||
            status === unsupportedMediaAnimationIssue,
        )
      }
      className={
        integrated
          ? "min-w-0"
          : `block w-full min-w-0 rounded-(--radius-surface) border border-dashed p-4 text-center transition-colors sm:p-6 ${dragging ? "border-(--accent-solid) bg-(--accent-solid)/10" : "border-(--field-border) bg-(--surface-rail)"}`
      }
      onDragEnter={
        dropTarget
          ? (event) => {
              event.preventDefault();
              setDragging(true);
            }
          : undefined
      }
      onDragLeave={
        dropTarget
          ? (event) => {
              if (
                !(event.relatedTarget instanceof Node) ||
                !event.currentTarget.contains(event.relatedTarget)
              ) {
                setDragging(false);
              }
            }
          : undefined
      }
      onDragOver={dropTarget ? (event) => event.preventDefault() : undefined}
      onDrop={
        dropTarget
          ? (event) => {
              event.preventDefault();
              setDragging(false);
              select(Array.from(event.dataTransfer.files));
            }
          : undefined
      }
    >
      {!integrated && (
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
            onClick={() => inputRef.current?.click()}
          >
            <span className="inline-flex items-center gap-2 border-b border-transparent transition-colors group-hover:border-current group-focus-visible:border-current motion-reduce:transition-none">
              <FaFileCirclePlus
                aria-hidden="true"
                className="size-4 shrink-0"
              />
              {multiple ? text("browseFiles") : text("browseFile")}
            </span>
          </button>
        </div>
      )}
      {running && !integrated && (
        <progress
          className="admin-progress mt-4 block w-full"
          aria-label={text("uploading")}
          max={uploads.length}
          value={
            uploads.filter(
              ({ status }) => status !== "queued" && status !== "uploading",
            ).length
          }
        />
      )}
      <input
        ref={pickerRef ?? inputRef}
        type="file"
        aria-label={title}
        multiple={multiple}
        accept={accept}
        disabled={running}
        hidden
        onChange={(event) => {
          if (event.currentTarget.files) {
            select(Array.from(event.currentTarget.files));
            event.currentTarget.value = "";
          }
        }}
      />
      {uploads.length > 0 && (
        <ul
          className="mt-4 grid w-full min-w-0 gap-2 text-sm"
          aria-live="polite"
        >
          {uploads
            .filter(
              (item) =>
                !integrated ||
                item.status === "invalidFile" ||
                item.status === "failedUpload" ||
                item.status === unsupportedMediaAnimationIssue,
            )
            .map((item) => (
              <li
                key={item.id}
                className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-2 rounded-md border border-(--surface-border) p-2 sm:grid-cols-[auto_minmax(0,1fr)_max-content]"
              >
                <UploadThumbnail file={item.file} />
                <div className="min-w-0 flex-1 wrap-anywhere">
                  <p className="font-medium">{item.file.name}</p>
                  <p className="text-(--text-muted)">
                    {number(item.file.size / 1024, {
                      maximumFractionDigits: 1,
                    })}{" "}
                    KiB ·{" "}
                    {item.status === unsupportedMediaAnimationIssue
                      ? translate(item.status)
                      : text(item.status)}
                  </p>
                  {item.status === "uploading" && (
                    <progress
                      className="admin-progress w-full"
                      aria-label={`${text("uploading")} ${item.file.name}`}
                    />
                  )}
                </div>
                {item.status === "failedUpload" && (
                  <AdminButton
                    type="button"
                    size="sm"
                    disabled={running}
                    onClick={() => void run([item])}
                  >
                    {text("retry")}
                  </AdminButton>
                )}
                <AdminButton
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="col-span-2 justify-self-end whitespace-nowrap sm:col-span-1"
                  disabled={running}
                  aria-label={`${text("removeUpload")} ${item.file.name}`}
                  onClick={() =>
                    setUploads((current) =>
                      current.filter(({ id }) => id !== item.id),
                    )
                  }
                >
                  {text("removeUpload")}
                </AdminButton>
              </li>
            ))}
        </ul>
      )}
      {tooMany && (
        <p role="alert" className="mt-3 w-full text-(--danger-text)">
          {multiple ? text("tooMany") : text("oneFile")}
        </p>
      )}
      {running && uploads.some(({ status }) => status === "queued") && (
        <AdminButton
          type="button"
          variant="ghost"
          className="w-fit"
          onClick={() => {
            stop.current = true;
            setUploads((current) =>
              current.map((item) =>
                item.status === "queued"
                  ? { ...item, status: "cancelled" }
                  : item,
              ),
            );
          }}
        >
          {text("stop")}
        </AdminButton>
      )}
    </section>
  );
}
