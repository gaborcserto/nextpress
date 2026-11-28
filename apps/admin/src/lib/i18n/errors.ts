import { ValidationIssueCodeSchema } from "@nextpress/shared/api-contracts";

import { ApiRequestError } from "@/lib/api/client";

import { getAdminMessage } from "./messages";

import type { AdminLocale, AdminMessageKey } from "./messages";

function validationIssueKey(code: unknown): AdminMessageKey {
  const result = ValidationIssueCodeSchema.safeParse(code);

  return result.success ? result.data : "errors.generic";
}

export function localizedValidationIssue(
  locale: AdminLocale,
  code: unknown,
): string {
  return getAdminMessage(locale, validationIssueKey(code));
}

export function apiErrorMessageKey(
  error: unknown,
  fallback: AdminMessageKey,
): AdminMessageKey {
  if (error instanceof ApiRequestError) {
    switch (error.status) {
      case 400:
      case 422:
        return validationIssueKey(error.issueCode);
      case 401:
      case 403:
        return "auth.accessDenied";
      default:
        return fallback;
    }
  }

  return error instanceof TypeError ? "errors.network" : fallback;
}
