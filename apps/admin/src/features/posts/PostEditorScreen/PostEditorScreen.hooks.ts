import { EMPTY_SLATE_VALUE } from "@/features/content/editor/editor";
import { useRecordEditor } from "@/features/content/editor/useRecordEditor";

import { createPostApi, updatePostApi } from "../post.client";

import type { PostFormValues } from "@/features/content/editor/contracts";

const EMPTY_INITIAL: PostFormValues = {
  status: "DRAFT",
  slug: "",
  title: "",
  excerpt: EMPTY_SLATE_VALUE,
  content: EMPTY_SLATE_VALUE,
  tags: [],
  categories: [],
  cover: null,
  pageDocument: null,
  publishedAt: null,
};

export function usePostEditor(postId?: string) {
  return useRecordEditor({
    id: postId,
    endpoint: "/api/post",
    listHref: "/admin/posts",
    label: "Post",
    initial: EMPTY_INITIAL,
    create: createPostApi,
    update: updatePostApi,
  });
}
