import { unsupportedMediaAnimationIssue } from "@nextpress/shared/api-contracts";
import {
  DocumentFilenameSchema,
  documentMime,
  maxDocumentUploadBytes,
  maxMediaUploadBytes,
  MediaInputMimeSchema,
} from "@nextpress/shared/media";

import { ApiRequestError } from "@/lib/api/client";

export const batchLimit = 12;

export type UploadStatus =
  | "queued"
  | "uploading"
  | "uploaded"
  | "invalidFile"
  | typeof unsupportedMediaAnimationIssue
  | "failedUpload"
  | "cancelled";

export type Upload = {
  id: number;
  file: File;
  status: UploadStatus;
};

/** Documents use the document endpoint in the document picker, and PDFs in the combined picker. */
export function isDocumentUpload(file: File, documents: boolean, all: boolean) {
  return documents || (all && file.type === documentMime);
}

export function isAcceptedUpload(file: File, isDocument: boolean) {
  if (isDocument) {
    return (
      file.size <= maxDocumentUploadBytes &&
      file.type === documentMime &&
      DocumentFilenameSchema.safeParse(file.name).success
    );
  }

  return (
    file.size <= maxMediaUploadBytes &&
    MediaInputMimeSchema.safeParse(file.type).success
  );
}

export function uploadAccept(documents: boolean, all: boolean) {
  if (documents) {
    return documentMime;
  }

  const imageTypes = MediaInputMimeSchema.options.join(",");

  return [imageTypes, ...(all ? [documentMime] : [])].join(",");
}

/** Statuses an integrated picker keeps visible, because the person has to act on them. */
export function needsAttention(status: UploadStatus) {
  return (
    status === "invalidFile" ||
    status === "failedUpload" ||
    status === unsupportedMediaAnimationIssue
  );
}

export function failureStatus(error: unknown): UploadStatus {
  return error instanceof ApiRequestError &&
    error.status === 400 &&
    error.issueCode === unsupportedMediaAnimationIssue
    ? unsupportedMediaAnimationIssue
    : "failedUpload";
}

export function withItemStatus(
  uploads: Upload[],
  id: number,
  status: UploadStatus,
) {
  return uploads.map((item) => (item.id === id ? { ...item, status } : item));
}

export function cancelQueued(uploads: Upload[]) {
  return uploads.map((item) =>
    item.status === "queued" ? { ...item, status: "cancelled" as const } : item,
  );
}
