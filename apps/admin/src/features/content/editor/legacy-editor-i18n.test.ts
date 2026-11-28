import { describe, expect, it, vi } from "vitest";

vi.mock("@/ui/utils", () => ({ showToast: vi.fn() }));

import { localizedValidationIssue } from "@/lib/i18n/errors";
import { showToast } from "@/ui/utils";

import {
  readLegacyUpdateResponse,
  reportLegacySaveFailure,
} from "./legacy-editor";

describe("content editor validation feedback", () => {
  it.each(["validation.invalidType", undefined, "validation.future"])(
    "presents issue %s in the current locale",
    async (code) => {
      const response = new Response(
        JSON.stringify({
          error: "Invalid",
          issues: [{ path: "title", message: "Unsafe server text", code }],
        }),
        { status: 400 },
      );
      const result = await readLegacyUpdateResponse(response);

      if (result.ok) {
        throw new Error("Expected validation failure");
      }

      const english = localizedValidationIssue("en", result.issueCode);
      const hungarian = localizedValidationIssue("hu", result.issueCode);
      reportLegacySaveFailure("en", result.status, true, result.issueCode);
      expect(showToast).toHaveBeenLastCalledWith(english, "warning");
      reportLegacySaveFailure("hu", result.status, true, result.issueCode);
      expect(showToast).toHaveBeenLastCalledWith(hungarian, "warning");
      expect(hungarian).not.toBe(english);
    },
  );
});
