import type { AdminMessageKey } from "@/lib/i18n/messages";

import type { RevisionAction } from "./RevisionEditor.types";

export const revisionActions = {
  save: {
    label: "revisions.saveWorking",
    success: "revisions.saveSuccess",
    error: "revisions.saveError",
  },
  restore: {
    label: "revisions.restoreAction",
    success: "revisions.restoreSuccess",
    error: "revisions.restoreError",
  },
  publish: {
    label: "revisions.publishAction",
    success: "revisions.publishSuccess",
    error: "revisions.publishError",
  },
  unpublish: {
    label: "revisions.unpublishAction",
    success: "revisions.unpublishSuccess",
    error: "revisions.unpublishError",
  },
  preview: {
    label: "revisions.previewAction",
    success: "revisions.previewSuccess",
    error: "revisions.previewError",
  },
} satisfies Record<
  RevisionAction,
  { label: AdminMessageKey; success: AdminMessageKey; error: AdminMessageKey }
>;
