"use client";

import { AdminButton, Alert } from "@/ui/primitives";

import type { BulkContentResult } from "@nextpress/shared/api-contracts";

import type { AdminMessageKey } from "@/lib/i18n/messages";

import type { ContentListItem } from "./ContentList.types";

type Translate = (
  key: AdminMessageKey,
  values?: Readonly<Record<string, string | number>>,
) => string;

export type BulkNotice = {
  tone: "success" | "warning";
  message: string;
  failures: { id: string; title: string; reason: string }[];
};

const failureReasonKeys: Record<string, AdminMessageKey> = {
  conflict: "content.bulkFailure.conflict",
  forbidden: "content.bulkFailure.forbidden",
  notFound: "content.bulkFailure.notFound",
  protected: "content.bulkFailure.protected",
  validation: "content.bulkFailure.validation",
};

/** Summarizes the per-item outcomes of a bulk request for the list. */
export function buildBulkNotice(
  result: BulkContentResult,
  items: readonly ContentListItem[],
  translate: Translate,
): BulkNotice {
  const titles = new Map(items.map(({ id, title }) => [id, title]));
  const updated = result.results.filter(({ outcome }) => outcome === "updated");
  const unchanged = result.results.filter(
    ({ outcome }) => outcome === "unchanged",
  );
  const failures = result.results.flatMap(({ id, outcome, code }) => {
    if (outcome !== "failed") {
      return [];
    }

    return [
      {
        id,
        title: titles.get(id) ?? id,
        reason: translate(
          failureReasonKeys[code ?? ""] ?? "content.bulkFailure.generic",
        ),
      },
    ];
  });

  if (failures.length > 0) {
    return {
      tone: "warning",
      message: translate("content.bulkPartialFailure", {
        failed: failures.length,
        updated: updated.length,
      }),
      failures,
    };
  }

  const summary = [
    translate("content.bulkUpdated", { count: updated.length }),
    unchanged.length > 0
      ? translate("content.bulkUnchanged", { count: unchanged.length })
      : null,
  ];

  return {
    tone: "success",
    message: summary.filter(Boolean).join(" "),
    failures: [],
  };
}

export function ContentBulkNotice({
  notice,
  onDismissAction,
  dismissLabel,
}: {
  notice: BulkNotice;
  onDismissAction: () => void;
  dismissLabel: string;
}) {
  return (
    <div className="space-y-2">
      <Alert status={notice.tone} message={notice.message} />
      {notice.failures.length > 0 && (
        <ul className="list-disc pl-6 text-sm">
          {notice.failures.map((failure) => (
            <li key={failure.id}>
              <span className="font-semibold">{failure.title}</span>
              {": "}
              {failure.reason}
            </li>
          ))}
        </ul>
      )}
      <AdminButton size="sm" variant="ghost" onClick={onDismissAction}>
        {dismissLabel}
      </AdminButton>
    </div>
  );
}
