import { describe, expect, it, vi } from "vitest";

vi.mock("@/ui/utils", () => ({ showToast: vi.fn() }));

import { localizedValidationIssue } from "@/lib/i18n/errors";
import { showToast } from "@/ui/utils";

import {
  readLegacyUpdateResponse,
  reportLegacySaveFailure,
} from "./legacy-editor";

describe("content editor validation feedback", () => {
  it("distinguishes protected identity from version and unknown conflicts", async () => {
    const response = new Response(
      JSON.stringify({
        error: "private",
        code: "PROTECTED_SYSTEM_PAGE_IDENTITY",
      }),
      { status: 409 },
    );
    const result = await readLegacyUpdateResponse(response);

    if (result.ok) {
      throw new Error("Expected conflict");
    }

    reportLegacySaveFailure("en", result.status, true, result.issueCode);
    expect(showToast).toHaveBeenLastCalledWith(
      "Protected system pages cannot change their page type or canonical slug.",
      "warning",
    );
    reportLegacySaveFailure("hu", result.status, true, result.issueCode);
    expect(showToast).toHaveBeenLastCalledWith(
      "A v?dett rendszeroldalak t?pusa ?s kanonikus keres?bar?t neve nem m?dos?that?.",
      "warning",
    );
    reportLegacySaveFailure("en", 409, true);
    expect(showToast).toHaveBeenLastCalledWith(
      "Save failed. Your edits are retained. Retry saving.",
      "warning",
    );
    reportLegacySaveFailure("en", 409, true, "UNKNOWN");
    expect(showToast).toHaveBeenLastCalledWith(
      "Save failed. Your edits are retained. Retry saving.",
      "warning",
    );
  });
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
