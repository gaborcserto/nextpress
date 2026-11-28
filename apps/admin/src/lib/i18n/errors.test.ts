import { ValidationIssueCodeSchema } from "@nextpress/shared/api-contracts";
import { describe, expect, it } from "vitest";

import { localizedValidationIssue } from "./errors";

describe("localized validation issues", () => {
  it("uses a known identifier in the selected locale", () => {
    expect(localizedValidationIssue("en", "validation.invalidType")).toBe(
      "The value has an invalid type.",
    );
    expect(localizedValidationIssue("hu", "validation.invalidType")).not.toBe(
      localizedValidationIssue("en", "validation.invalidType"),
    );
  });

  it("uses a safe generic message for absent or unknown identifiers", () => {
    expect(localizedValidationIssue("en", undefined)).toBe(
      "Something went wrong. Please try again.",
    );
    expect(localizedValidationIssue("en", "future.code")).toBe(
      localizedValidationIssue("en", undefined),
    );
  });

  it("provides a translation for every supported issue identifier", () => {
    for (const code of ValidationIssueCodeSchema.options) {
      expect(localizedValidationIssue("en", code)).not.toBe(
        localizedValidationIssue("en", undefined),
      );
      expect(localizedValidationIssue("hu", code)).not.toBe(
        localizedValidationIssue("hu", undefined),
      );
    }
  });
});
