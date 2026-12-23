import { useCallback, useRef, useState } from "react";

import { useContentList } from "@/hooks/useContentList";
import { apiFetch } from "@/lib/api";
import { ApiRequestError } from "@/lib/api/client";
import { apiErrorMessageKey } from "@/lib/i18n/errors";
import { useTranslations } from "@/lib/i18n/use-translations";
import { showToast } from "@/ui/utils";

import { fetchPostList, PostListResponseError } from "./postListFetcher";

function shouldRetryPostList(error: Error) {
  return !(error instanceof PostListResponseError);
}

/**
 * Load paginated list of posts from /api/post.
 */
export function usePostsList() {
  return useContentList("/api/post", {
    fetcher: fetchPostList,
    shouldRetryOnError: shouldRetryPostList,
  });
}

/**
 * Delete a single post by id via /api/post/[id].
 */
export function useDeletePost(onDeleted?: () => void) {
  const translate = useTranslations();
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const deletingRef = useRef(false);

  const deletePost = useCallback(
    async (id: string) => {
      if (deletingRef.current) {
        return;
      }

      deletingRef.current = true;
      setDeletingId(id);

      try {
        const response = await apiFetch(`/api/post/${id}`, {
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
          translate(apiErrorMessageKey(error, "posts.deleteError")),
        );
      } finally {
        deletingRef.current = false;
        setDeletingId(null);
      }
    },
    [onDeleted, translate],
  );

  return { deletingId, deletePost };
}
