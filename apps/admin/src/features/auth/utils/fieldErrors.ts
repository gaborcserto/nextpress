import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
} from "@nextpress/shared/auth-policy";

import type { ZodIssue } from "zod";

import type { AdminMessageKey } from "@/lib/i18n/messages";

export type AuthFieldIssue = {
  key: AdminMessageKey;
  values?: { minimum: number };
};

function authFieldIssue(
  field: string,
  issue: ZodIssue,
  value?: string,
): AuthFieldIssue {
  if (field === "email") {
    return {
      key:
        issue.code === "too_small" ? "auth.emailRequired" : "auth.invalidEmail",
    };
  }

  if (field === "name") {
    return {
      key: issue.code === "too_big" ? "auth.nameTooLong" : "auth.nameTooShort",
    };
  }

  if (field === "password" || field === "confirm") {
    if (
      issue.code === "too_big" ||
      (value !== undefined && value.length > MAX_PASSWORD_LENGTH)
    ) {
      return { key: "auth.passwordTooLong" };
    }

    if (issue.code === "too_small" && typeof issue.minimum === "number") {
      return issue.minimum === 1
        ? { key: "auth.passwordRequired" }
        : { key: "auth.passwordTooShort", values: { minimum: issue.minimum } };
    }

    if (issue.code === "custom" && value !== undefined) {
      if (Array.from(value).length < MIN_PASSWORD_LENGTH) {
        return {
          key: "auth.passwordTooShort",
          values: { minimum: MIN_PASSWORD_LENGTH },
        };
      }

      if (field === "confirm") {
        return { key: "auth.passwordMismatch" };
      }
    }
  }

  return { key: "errors.generic" };
}

export function fieldErrorsFromIssues(
  issues: readonly ZodIssue[],
  values: { password?: string; confirm?: string } = {},
) {
  const errors: Partial<Record<string, AuthFieldIssue>> = {};

  for (const issue of issues) {
    const field = issue.path[0];

    if (typeof field === "string" && !errors[field]) {
      errors[field] = authFieldIssue(
        field,
        issue,
        field === "password" || field === "confirm" ? values[field] : undefined,
      );
    }
  }

  return errors;
}

// The translated validation message for one field, or undefined when the field is valid.
export function fieldIssueMessage(
  issue: AuthFieldIssue | undefined,
  translate: (key: AdminMessageKey, values?: { minimum: number }) => string,
) {
  return issue && translate(issue.key, issue.values);
}
