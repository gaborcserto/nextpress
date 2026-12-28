import { slateToString } from "@/features/content/editor/editor";
import {
  readRecordCreateResponse,
  readRecordUpdateResponse,
  type RecordUpdate,
} from "@/features/content/editor/record-save";
import { apiFetch } from "@/lib/api";

import type { PageSchema } from "@nextpress/shared/api-contracts";
import type { WorkingPatch } from "@nextpress/shared/working-aggregate";
import type { z } from "zod";

import type { PostFormValues } from "@/features/content/editor/contracts";

/**
 * Data Transfer Object used when creating or updating a Post via the API.
 * This represents the normalized, backend-facing shape of PostFormValues.
 */
export type PostDto = z.input<typeof PageSchema>;

/**
 * Convert PostFormValues coming from the UI into a PostDto
 * suitable for API submission.
 *
 * - Extracts tag and category IDs
 * - Serializes validated rich-content documents
 */
function postValuesToDto(values: PostFormValues): PostDto {
  return { ...postContentFields(values), status: values.status };
}

export function postWorkingPatch(values: PostFormValues): WorkingPatch {
  const dto = postValuesToDto(values);

  return {
    title: dto.title,
    slug: dto.slug,
    content: dto.content,
    tagIds: dto.tagIds,
    categoryIds: dto.categoryIds,
    excerpt: dto.excerpt,
    editorialLabel: values.editorialLabel ?? null,
  };
}

function postContentFields(
  values: RecordUpdate<PostFormValues>,
): Omit<PostDto, "status"> {
  const tagIds = taxonomyIdsOf(values.tags);
  const categoryIds = taxonomyIdsOf(values.categories);

  return {
    type: "POST",
    slug: values.slug,
    title: values.title,
    excerpt: slateToString(values.excerpt),
    editorialLabel: values.editorialLabel ?? null,
    content: slateToString(values.content),
    coverId:
      values.cover === undefined ? undefined : (values.cover?.id ?? null),
    pageDocument: values.pageDocument ?? undefined,
    tagIds,
    categoryIds,
    ...(values.publishedAt !== undefined
      ? { publishedAt: values.publishedAt }
      : {}),
  };
}

function taxonomyIdsOf(values: { id?: string }[] | undefined): string[] {
  return (
    values?.map((item) => item.id).filter((id): id is string => !!id) ?? []
  );
}

/**
 * Minimal API response wrapper used by post create/update calls.
 */
export type PostApiResult = {
  ok: boolean;
  status: number;
  issueCode?: string;
};

/**
 * Create a new post via the API.
 */
export async function createPostApi(
  values: PostFormValues,
): Promise<PostApiResult> {
  const body = postValuesToDto(values);

  const res = await apiFetch("/api/post", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  return readRecordCreateResponse(res);
}

/**
 * Update an existing post by ID via the API.
 */
export async function updatePostApi(
  id: string,
  values: RecordUpdate<PostFormValues>,
  expectedVersion: number,
) {
  const body = {
    ...postContentFields(values),
    status: values.status,
    expectedVersion,
  };

  const res = await apiFetch(`/api/post/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  return readRecordUpdateResponse(res);
}
