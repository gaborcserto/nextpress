import { describe, expect, it } from "vitest";

import { createAdminTranslations, getAdminMessage } from "./messages";
import english from "../../../locales/en.json";
import hungarian from "../../../locales/hu.json";

describe("Admin messages", () => {
  it("keeps flat keys, translated values and interpolation parameters aligned", () => {
    expect(Object.keys(hungarian).sort()).toEqual(Object.keys(english).sort());

    for (const [key, value] of Object.entries(english)) {
      expect(key).toMatch(/^[a-z][a-zA-Z0-9]*(\.[a-z][a-zA-Z0-9]*)+$/);
      expect(typeof value).toBe("string");
      const translated = hungarian[key as keyof typeof hungarian];
      expect(typeof translated).toBe("string");
      expect(translated.trim()).not.toBe("");
      expect((translated.match(/\{[a-zA-Z]\w*\}/g) ?? []).sort()).toEqual(
        (value.match(/\{[a-zA-Z]\w*\}/g) ?? []).sort(),
      );
    }
  });

  it("looks up scoped messages and falls back to English for unknown locales", () => {
    expect(createAdminTranslations("en", "general")("actions.save")).toBe(
      "Save",
    );
    expect(getAdminMessage("unsupported", "general.actions.save")).toBe("Save");
  });
});
