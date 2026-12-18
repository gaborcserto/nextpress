"use client";

import {
  BulkContentResultSchema,
  ContentRecordSchema,
} from "@nextpress/shared/api-contracts";

import { apiFetch } from "@/lib/api";
import { ApiRequestError } from "@/lib/api/client";

import type {
  BulkContentCommand,
  BulkContentResult,
} from "@nextpress/shared/api-contracts";

export type ContentEndpoint = "/api/pages" | "/api/post";

/** Applies one bulk command; the response carries an outcome for every item. */
export async function applyBulkContentCommand(
  endpoint: ContentEndpoint,
  command: BulkContentCommand,
): Promise<BulkContentResult> {
  const response = await apiFetch(`${endpoint}/bulk`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(command),
  });

  if (!response.ok) {
    throw new ApiRequestError("Bulk content action rejected", response.status);
  }

  return BulkContentResultSchema.parse(await response.json());
}

/** Creates a draft copy and returns its id for navigation to the editor. */
export async function duplicateContent(
  endpoint: ContentEndpoint,
  id: string,
): Promise<string> {
  const response = await apiFetch(`${endpoint}/${id}/duplicate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  });

  if (!response.ok) {
    throw new ApiRequestError("Content duplication rejected", response.status);
  }

  return ContentRecordSchema.pick({ id: true }).parse(await response.json()).id;
}
