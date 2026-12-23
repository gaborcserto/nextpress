import { useEffect, useState } from "react";

import { ApiRequestError, jsonResult } from "@/lib/api";

import {
  hierarchyEndpoint,
  hierarchyList,
  type HierarchyPage,
} from "./page-hierarchy";

export type HierarchyFailure = "failed" | "unauthorized" | null;

// The hierarchy is fetched the first time the panel opens, and again on retry.
export function usePageHierarchyLoad() {
  const [attempt, setAttempt] = useState(0);
  const [pages, setPages] = useState<HierarchyPage[] | null>(null);
  const [failure, setFailure] = useState<HierarchyFailure>(null);

  useEffect(() => {
    if (!attempt) {
      return;
    }

    const controller = new AbortController();

    async function load() {
      const [data, error] = await jsonResult<unknown>(hierarchyEndpoint, {
        signal: controller.signal,
      });

      if (controller.signal.aborted) {
        return;
      }

      const parsed = hierarchyList.safeParse(data);

      if (!error && parsed.success) {
        setPages(parsed.data);
      } else if (
        error instanceof ApiRequestError &&
        [401, 403].includes(error.status)
      ) {
        setFailure("unauthorized");
      } else {
        setFailure("failed");
      }
    }

    void load();

    return () => controller.abort();
  }, [attempt]);

  function retry() {
    setFailure(null);
    setAttempt(attempt + 1);
  }

  return { attempt, setAttempt, pages, setPages, failure, retry };
}
