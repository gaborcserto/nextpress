import { type MediaAsset } from "@nextpress/shared/media";
import {
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from "react";

import { type useTranslations } from "@/lib/i18n/use-translations";
import { showToast } from "@/ui/utils";

import {
  failureStatus,
  withItemStatus,
  isAcceptedUpload,
  isDocumentUpload,
  type Upload,
  type UploadStatus,
} from "./media-upload-rules";
import { uploadMediaFile } from "./media-upload.client";

type Translate = ReturnType<typeof useTranslations<"media">>;

export type BatchOptions = {
  text: Translate;
  documents: boolean;
  all: boolean;
  folderId: string | null;
  isStopped: () => boolean;
  setUploads: Dispatch<SetStateAction<Upload[]>>;
  onAssetUploaded?: (asset: MediaAsset) => void;
  onUploaded: (assets: MediaAsset[], complete: boolean) => void;
};

/** Uploads a batch in selection order, reporting progress in a toast. Stored assets are appended to `uploaded`. */
async function runUploadBatch(batch: Upload[], options: BatchOptions) {
  const uploaded: MediaAsset[] = [];
  let completed = 0;

  const progress = () =>
    options.text("uploadBatchProgress", { completed, total: batch.length });
  const toast = showToast(progress(), "loading");

  try {
    for (const item of batch) {
      if (options.isStopped()) {
        setStatus(options, item.id, "cancelled");
      } else {
        await uploadItem(item, uploaded, options);
      }

      completed++;
      toast(progress(), "loading");
    }
  } finally {
    reportBatch(toast, options.text, uploaded.length, batch.length);

    if (uploaded.length) {
      options.onUploaded(uploaded, uploaded.length === batch.length);
    }
  }
}

async function uploadItem(
  item: Upload,
  uploaded: MediaAsset[],
  options: BatchOptions,
) {
  const isDocument = isDocumentUpload(
    item.file,
    options.documents,
    options.all,
  );

  if (!isAcceptedUpload(item.file, isDocument)) {
    setStatus(options, item.id, "invalidFile");

    return;
  }

  setStatus(options, item.id, "uploading");
  let asset: MediaAsset | undefined;

  try {
    asset = await uploadMediaFile(item.file, isDocument, options.folderId);
    uploaded.push(asset);
    setStatus(options, item.id, "uploaded");
  } catch (error) {
    setStatus(options, item.id, failureStatus(error));
  }

  if (asset) {
    options.onAssetUploaded?.(asset);
  }
}

function setStatus(options: BatchOptions, id: number, status: UploadStatus) {
  options.setUploads((previous) => withItemStatus(previous, id, status));
}

function reportBatch(
  toast: ReturnType<typeof showToast>,
  text: Translate,
  count: number,
  total: number,
) {
  const values = { count, total };
  const complete = count === total;

  toast(
    complete
      ? text("uploadBatchSuccess", values)
      : count
        ? text("uploadBatchPartial", values)
        : text("uploadBatchFailure", values),
    complete ? "success" : "error",
  );
}

export type BatchSession = {
  busy: MutableRefObject<boolean>;
  stop: MutableRefObject<boolean>;
  setRunning: (running: boolean) => void;
};

/** Starts a batch unless one is already running; the busy and running flags are always cleared afterwards. */
export async function startUploadBatch(
  batch: Upload[],
  session: BatchSession,
  options: Omit<BatchOptions, "isStopped">,
) {
  if (!batch.length || session.busy.current) {
    return;
  }

  session.busy.current = true;
  session.stop.current = false;
  session.setRunning(true);

  try {
    await runUploadBatch(batch, {
      ...options,
      isStopped: () => session.stop.current,
    });
  } finally {
    session.busy.current = false;
    session.setRunning(false);
  }
}
