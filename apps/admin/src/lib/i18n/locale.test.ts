import { describe, expect, it } from "vitest";

import { resolveAdminLocale } from "./locale";

describe("Admin locale precedence", () => {
  it("keeps an explicit preference ahead of browser languages", () => {
    expect(resolveAdminLocale("en", "hu,en;q=0.8")).toBe("en");
    expect(resolveAdminLocale("hu", "en-US")).toBe("hu");
  });

  it("uses the highest quality supported language and falls back to English", () => {
    expect(resolveAdminLocale(undefined, "fr,hu-HU;q=0.8,en;q=0.5")).toBe("hu");
    expect(resolveAdminLocale("invalid", "hu;q=0,en;q=0.4")).toBe("en");
    expect(resolveAdminLocale(undefined, "fr")).toBe("en");
  });
});
