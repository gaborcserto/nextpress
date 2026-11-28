import { describe, expect, it } from "vitest";

import { interpolate, normalizeLocale, pluralCategory } from "./i18n";

describe("internationalization primitives", () => {
  it("normalizes supported language tags and falls back to English", () => {
    expect(normalizeLocale("HU-hu")).toBe("hu");
    expect(normalizeLocale("en_US")).toBe("en");
    expect(normalizeLocale("fr")).toBe("en");
    expect(normalizeLocale(null)).toBe("en");
  });

  it("interpolates named values and preserves missing placeholders", () => {
    expect(interpolate("{count} posts on {page}", { count: 2 })).toBe(
      "2 posts on {page}",
    );
  });

  it("selects native plural categories", () => {
    expect(pluralCategory("en", 1)).toBe("one");
    expect(pluralCategory("en", 2)).toBe("other");
    expect(pluralCategory("hu", 1)).toBe("one");
  });
});
