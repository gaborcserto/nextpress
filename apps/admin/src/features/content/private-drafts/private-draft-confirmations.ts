/** Copy for each confirmation a private-draft action can ask for. */
export const recoveryConfirmation = {
  publish: {
    title: "drafts.confirmPublish",
    description: "drafts.confirmPublishDetail",
  },
  unpublish: {
    title: "drafts.confirmUnpublish",
    description: "drafts.confirmUnpublishDetail",
  },
  schedule: {
    title: "drafts.confirmSchedule",
    description: "drafts.confirmScheduleDetail",
  },
  cancelSchedule: {
    title: "drafts.confirmCancelSchedule",
    description: "drafts.confirmCancelScheduleDetail",
  },
  local: {
    title: "drafts.confirmDiscardLocal",
    description: "drafts.confirmDiscardLocalDetail",
  },
  reset: {
    title: "drafts.confirmReset",
    description: "drafts.confirmResetDetail",
  },
  reload: {
    title: "drafts.confirmReload",
    description: "drafts.confirmReloadDetail",
  },
  restore: {
    title: "drafts.confirmRestore",
    description: "drafts.confirmRestoreDetail",
  },
  legacy: {
    title: "drafts.confirmLegacy",
    description: "drafts.confirmLegacyDetail",
  },
} as const;

export type ConfirmationKey = keyof typeof recoveryConfirmation;
