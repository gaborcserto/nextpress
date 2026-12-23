import { unsupportedMediaAnimationIssue } from "@nextpress/shared/api-contracts";

import { useFormatter, useTranslations } from "@/lib/i18n/use-translations";
import { AdminButton } from "@/ui/primitives";

import { needsAttention, type Upload } from "./media-upload-rules";
import { UploadThumbnail } from "./UploadThumbnail";

/** The queued, uploading and finished files. An integrated picker lists only the files that need action. */
export function MediaUploadList({
  uploads,
  integrated,
  running,
  onRetry,
  onRemove,
}: {
  uploads: Upload[];
  integrated: boolean;
  running: boolean;
  onRetry: (item: Upload) => void;
  onRemove: (id: number) => void;
}) {
  if (uploads.length === 0) {
    return null;
  }

  return (
    <ul className="mt-4 grid w-full min-w-0 gap-2 text-sm" aria-live="polite">
      {uploads
        .filter((item) => !integrated || needsAttention(item.status))
        .map((item) => (
          <UploadRow
            key={item.id}
            item={item}
            running={running}
            onRetry={onRetry}
            onRemove={onRemove}
          />
        ))}
    </ul>
  );
}

/** The batch progress bar shown while a standalone picker is sending files. */
export function UploadProgressBar({ uploads }: { uploads: Upload[] }) {
  const text = useTranslations("media");
  const finished = uploads.filter(
    ({ status }) => status !== "queued" && status !== "uploading",
  ).length;

  return (
    <progress
      className="admin-progress mt-4 block w-full"
      aria-label={text("uploading")}
      max={uploads.length}
      value={finished}
    />
  );
}

type QueueNotesSource = {
  tooMany: boolean;
  running: boolean;
  uploads: Upload[];
  stopQueued: () => void;
};

/** The over-limit message and the stop button, shown beside the queue. */
export function UploadQueueNotes({
  queue,
  multiple,
}: {
  queue: QueueNotesSource;
  multiple: boolean;
}) {
  const text = useTranslations("media");
  const showStop =
    queue.running && queue.uploads.some(({ status }) => status === "queued");

  return (
    <>
      {queue.tooMany && (
        <p role="alert" className="mt-3 w-full text-(--danger-text)">
          {multiple ? text("tooMany") : text("oneFile")}
        </p>
      )}
      {showStop && (
        <AdminButton
          type="button"
          variant="ghost"
          className="w-fit"
          onClick={queue.stopQueued}
        >
          {text("stop")}
        </AdminButton>
      )}
    </>
  );
}

function UploadRow({
  item,
  running,
  onRetry,
  onRemove,
}: {
  item: Upload;
  running: boolean;
  onRetry: (item: Upload) => void;
  onRemove: (id: number) => void;
}) {
  const text = useTranslations("media");

  return (
    <li className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-2 rounded-md border border-(--surface-border) p-2 sm:grid-cols-[auto_minmax(0,1fr)_max-content]">
      <UploadThumbnail file={item.file} />
      <UploadRowDetails item={item} />
      {item.status === "failedUpload" && (
        <AdminButton
          type="button"
          size="sm"
          disabled={running}
          onClick={() => onRetry(item)}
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
        onClick={() => onRemove(item.id)}
      >
        {text("removeUpload")}
      </AdminButton>
    </li>
  );
}

function UploadRowDetails({ item }: { item: Upload }) {
  const text = useTranslations("media");
  const translate = useTranslations();
  const { number } = useFormatter();

  return (
    <div className="min-w-0 flex-1 wrap-anywhere">
      <p className="font-medium">{item.file.name}</p>
      <p className="text-(--text-muted)">
        {number(item.file.size / 1024, { maximumFractionDigits: 1 })} KiB ·{" "}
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
  );
}
