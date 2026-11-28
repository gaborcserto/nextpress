import { ValidationIssueCodeSchema } from "@nextpress/shared/api-contracts";
import { ZodError } from "zod";

import type { z } from "zod";

export type ValidationIssue = {
  path: string | null;
  message: string;
  code?: z.infer<typeof ValidationIssueCodeSchema>;
};

const publicIssueCodes: Readonly<
  Record<string, z.infer<typeof ValidationIssueCodeSchema>>
> = {
  invalid_type: "validation.invalidType",
  invalid_format: "validation.invalidFormat",
  invalid_value: "validation.invalidValue",
  too_small: "validation.tooSmall",
  too_big: "validation.tooBig",
  unrecognized_keys: "validation.unrecognizedFields",
} as const;

function publicCodeFor(issueCode: string) {
  return Object.hasOwn(publicIssueCodes, issueCode)
    ? publicIssueCodes[issueCode]
    : undefined;
}

export function zodIssues(err: unknown): ValidationIssue[] | null {
  if (!(err instanceof ZodError)) {
    return null;
  }

  return err.issues.map((issue) => {
    const custom =
      issue.code === "custom"
        ? ValidationIssueCodeSchema.safeParse(issue.params?.publicCode)
        : null;
    const code = custom?.success ? custom.data : publicCodeFor(issue.code);

    return {
      path: issue.path.length ? issue.path.join(".") : null,
      message: issue.message,
      ...(code ? { code } : {}),
    };
  });
}
