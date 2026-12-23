import { useEffect, useState } from "react";

import type { DetailTitle } from "./Breadcrumbs.types";

type BreadcrumbDetail = {
  detailId: string | null;
  isPostDetail: boolean;
  userId: string | null;
};

/** Loads the record title for a detail or user-edit path; the trail keeps its segment label until then. */
export function useBreadcrumbTitles({
  detailId,
  isPostDetail,
  userId,
}: BreadcrumbDetail): DetailTitle | null {
  const [detailTitle, setDetailTitle] = useState<DetailTitle | null>(null);

  useEffect(() => {
    if (!userId) {
      return;
    }

    const controller = new AbortController();
    fetch("/api/admin/users", { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: unknown) => {
        if (!Array.isArray(data)) {
          return;
        }

        const user = data.find(
          (entry) => entry?.id === decodeURIComponent(userId),
        );
        const title = user?.name || user?.email;

        if (typeof title === "string") {
          setDetailTitle({ id: userId, title });
        }
      })
      .catch(() => {});

    return () => controller.abort();
  }, [userId]);

  useEffect(() => {
    if (!detailId) {
      return;
    }

    const controller = new AbortController();
    const basePath = isPostDetail ? "/api/post" : "/api/pages";

    fetch(`${basePath}/${detailId}`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const title = data?.item?.title ?? data?.title;

        if (typeof title === "string") {
          setDetailTitle({ id: detailId, title });
        }
      })
      .catch(() => {});

    return () => controller.abort();
  }, [detailId, isPostDetail]);

  return detailTitle;
}
