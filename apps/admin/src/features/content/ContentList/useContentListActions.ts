"use client";

import { useCallback } from "react";

import { apiErrorMessageKey } from "@/lib/i18n/errors";
import { useTranslations } from "@/lib/i18n/use-translations";

import {
  applyBulkContentCommand,
  duplicateContent,
  type ContentEndpoint,
} from "./content-actions.client";

import type { BulkContentCommand } from "@nextpress/shared/api-contracts";

/** Applies a bulk command, then refreshes the list so outcomes are visible. */
export function useBulkContentAction(
  endpoint: ContentEndpoint,
  onChangedAction: () => unknown,
) {
  const translate = useTranslations();

  return useCallback(
    async (command: BulkContentCommand) => {
      try {
        const result = await applyBulkContentCommand(endpoint, command);

        await onChangedAction();

        return result;
      } catch (error) {
        throw new Error(
          translate(apiErrorMessageKey(error, "content.bulkActionError")),
        );
      }
    },
    [endpoint, onChangedAction, translate],
  );
}

/** Creates a draft copy and resolves with the new content id. */
export function useDuplicateContent(endpoint: ContentEndpoint) {
  const translate = useTranslations();

  return useCallback(
    async (id: string) => {
      try {
        return await duplicateContent(endpoint, id);
      } catch (error) {
        throw new Error(
          translate(apiErrorMessageKey(error, "content.duplicateError")),
        );
      }
    },
    [endpoint, translate],
  );
}
