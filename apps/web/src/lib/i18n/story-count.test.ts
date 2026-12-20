import { describe, expect, it } from "vitest";

import { storyCountLabel } from "./messages";

describe("storyCountLabel", () => {
  it.each([
    [0, "0 stories"],
    [1, "1 story"],
    [2, "2 stories"],
    [12, "12 stories"],
  ] as const)("uses the English plural form for %i", (count, label) => {
    expect(storyCountLabel("en", count)).toBe(label);
  });

  it.each([
    [0, "0 bejegyzés"],
    [1, "1 bejegyzés"],
    [2, "2 bejegyzés"],
  ] as const)("keeps the Hungarian form for %i", (count, label) => {
    expect(storyCountLabel("hu", count)).toBe(label);
  });

  it("formats large counts with the locale's grouping", () => {
    expect(storyCountLabel("en", 1200)).toBe("1,200 stories");
  });
});
