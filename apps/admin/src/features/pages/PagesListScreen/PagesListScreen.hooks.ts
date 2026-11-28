"use client";

import { useCallback, useRef, useState } from "react";

import { useContentList } from "@/hooks/useContentList";
import { apiFetch } from "@/lib/api";
import { ApiRequestError } from "@/lib/api/client";
import { apiErrorMessageKey } from "@/lib/i18n/errors";
import { useTranslations } from "@/lib/i18n/use-translations";
import { showToast } from "@/ui/utils";

export function usePagesList() {
  return useContentList("/api/pages");
}

export function useDeletePage(onDeleted?: () => void) {
  const translate = useTranslations();
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const deletingRef = useRef(false);

  const deletePage = useCallback(
    async (id: string) => {
      if (deletingRef.current) {
        return;
      }

      deletingRef.current = true;
      setDeletingId(id);

      try {
        const response = await apiFetch(`/api/pages/${id}`, {
          method: "DELETE",
        });

        if (!response.ok) {
          throw new ApiRequestError(
            "Content deletion rejected",
            response.status,
          );
        }

        showToast(translate("general.deleted"), "success");
        await onDeleted?.();
      } catch (error) {
        throw new Error(
          translate(apiErrorMessageKey(error, "pages.deleteError")),
        );
      } finally {
        deletingRef.current = false;
        setDeletingId(null);
      }
    },
    [onDeleted, translate],
  );

  return { deletingId, deletePage };
}
