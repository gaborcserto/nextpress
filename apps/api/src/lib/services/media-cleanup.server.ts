import "server-only";

import { writeServerLog } from "@nextpress/shared/server-logging";

import { apiLogContext } from "@/lib/api/request-log-context.server";

import { mediaStorage } from "./media-storage.server";

export function isMissingFile(error: unknown) {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}

/** Remove an object the database no longer references; a file that is already gone counts as removed. */
export async function removeStoredObject(key: string) {
  try {
    await mediaStorage.remove(key);
  } catch (error) {
    if (!isMissingFile(error)) {
      logMediaCleanupFailure(error);
    }
  }
}

/** Log only the error class. Storage paths and provider messages stay out of operational logs. */
export function logMediaCleanupFailure(error?: unknown) {
  const code =
    error instanceof Error && "code" in error && typeof error.code === "string"
      ? error.code
      : undefined;

  writeServerLog("api", "media.cleanup_failed", {
    ...apiLogContext(),
    operation: "media",
    errorClass: code ?? (error instanceof Error ? error.name : undefined),
  });
}
