import { useState } from "react";

import { ApiRequestError, jsonFetcher } from "@/lib/api";
import { apiErrorMessageKey } from "@/lib/i18n/errors";

import {
  hierarchyEndpoint,
  hierarchyPage,
  type HierarchyPage,
} from "./page-hierarchy";

import type { AdminMessageKey } from "@/lib/i18n/messages";

// Saves a page's parent and sibling order. A conflict has its own message, since another
// editor may have moved the same page.
export function useHierarchySave(
  current: HierarchyPage,
  onSaved: (page: HierarchyPage) => void,
) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<AdminMessageKey | "">("");
  const [error, setError] = useState<AdminMessageKey | "">("");

  async function save(parentId: string, order: string) {
    setBusy(true);
    setError("");
    setMessage("");

    try {
      const result = await jsonFetcher<unknown>(hierarchyEndpoint, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: current.id,
          parentId: parentId || null,
          siblingOrder: Number(order),
          previousParentId: current.parentId,
          previousSiblingOrder: current.siblingOrder,
        }),
      });

      const saved = hierarchyPage
        .pick({ id: true, parentId: true, siblingOrder: true })
        .parse(result);

      onSaved({ ...current, ...saved });
      setMessage("pages.hierarchySaved");
    } catch (failure) {
      setError(
        failure instanceof ApiRequestError && failure.status === 409
          ? "pages.hierarchyConflict"
          : apiErrorMessageKey(failure, "pages.hierarchySaveError"),
      );
    } finally {
      setBusy(false);
    }
  }

  return { busy, message, error, save };
}
