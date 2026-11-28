import { describe, expect, it } from "vitest";

import {
  en,
  hu,
  messages,
  getMessage,
  getMessages,
  isLocale,
  isColorMode,
  loadedMessage,
} from "./messages";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function placeholders(value: string) {
  return [...new Set(value.match(/\{[a-zA-Z]\w*\}/g) ?? [])].sort().join(",");
}

function translationIssues(reference: unknown, candidate: unknown): string[] {
  if (!isRecord(reference) || !isRecord(candidate)) {
    return ["Mismatched structure"];
  }

  const issues: string[] = [];

  for (const [key, value] of Object.entries(reference)) {
    if (!Object.hasOwn(candidate, key)) {
      issues.push(`Missing key: ${key}`);
      continue;
    }

    if (
      typeof value !== "string" ||
      typeof candidate[key] !== "string" ||
      !(candidate[key] as string).trim()
    ) {
      issues.push(`Invalid message: ${key}`);
      continue;
    }

    if (placeholders(value) !== placeholders(candidate[key] as string)) {
      issues.push(`Mismatched placeholders: ${key}`);
    }

    if (!/^[a-z][a-zA-Z0-9]*(\.[a-z][a-zA-Z0-9]*)+$/.test(key)) {
      issues.push(`Invalid key: ${key}`);
    }
  }

  for (const key of Object.keys(candidate)) {
    if (!Object.hasOwn(reference, key)) {
      issues.push(`Extra key: ${key}`);
    }
  }

  return issues;
}

describe("JSON translation catalogs", () => {
  it.each(Object.entries(messages))(
    "validates all keys, values and placeholders in %s",
    (_locale, catalog) => {
      expect(translationIssues(en, catalog)).toEqual([]);
    },
  );
  it("rejects missing keys, non-flat values, and mismatched placeholders", () => {
    expect(
      translationIssues(
        { "posts.all": "{count} posts" },
        { "posts.extra": "Extra" },
      ),
    ).toEqual(["Missing key: posts.all", "Extra key: posts.extra"]);
    expect(
      translationIssues({ "posts.all": "{count} posts" }, { "posts.all": {} }),
    ).toEqual(["Invalid message: posts.all"]);
    expect(
      translationIssues(
        { "posts.all": "{count} posts" },
        { "posts.all": "{total} posts" },
      ),
    ).toEqual(["Mismatched placeholders: posts.all"]);
  });
  it("requires both plural variants in both catalogs", () => {
    for (const catalog of Object.values(messages)) {
      for (const key of [
        "posts.loadedOne",
        "posts.loadedMany",
        "search.countOne",
        "search.count",
      ] as const) {
        expect(catalog[key]).toBeTruthy();
      }
    }
  });
  it("uses English as the default and unsupported-locale fallback", () => {
    expect(getMessages()).toBe(en);
    expect(getMessages("fr")).toBe(en);
    expect(getMessage(undefined, "navigation.home")).toBe("Home");
    expect(getMessage("../hu", "appearance.dark")).toBe("Dark");
    expect(getMessages("hu")).toBe(hu);
    expect(getMessage("hu", "navigation.home")).toBe(hu["navigation.home"]);
  });
});

describe("visitor preferences", () => {
  it("allows only supported locales and modes", () => {
    for (const value of [null, "../../hu", "HU", "fr", {}]) {
      expect(isLocale(value)).toBe(false);
    }

    expect(isColorMode("system")).toBe(true);
    expect(isColorMode("auto")).toBe(false);
  });
  it("interpolates localized load announcements", () => {
    expect(loadedMessage("hu", 2, 3)).toContain("Oldal: 3");
    expect(loadedMessage("en", 1, 2)).toBe("Loaded 1 more post. Page 2.");
    expect(loadedMessage("en", 2, 3)).toBe("Loaded 2 more posts. Page 3.");
    expect(loadedMessage("en", 0, 1)).toBe("Loaded 0 more posts. Page 1.");
    expect(loadedMessage("en", 1234, 2000)).toBe(
      "Loaded 1,234 more posts. Page 2,000.",
    );
  });
});
