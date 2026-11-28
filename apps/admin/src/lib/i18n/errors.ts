import { ValidationIssueCodeSchema } from "@nextpress/shared/api-contracts";

import { getAdminMessage } from "./messages";

import type { AdminLocale } from "./messages";

export function localizedValidationIssue(
  locale: AdminLocale,
  code: unknown,
): string {
  const result = ValidationIssueCodeSchema.safeParse(code);

  return getAdminMessage(
    locale,
    result.success ? result.data : "errors.generic",
  );
}
