import { describe, expect, it } from "vitest";

import { mergeVisibleOrder, shownSections } from "./homepage-composition";

const order = ["categories", "carousel", "ticker", "featured"] as const;

describe("shownSections", () => {
  it("keeps the configured order of the sections the Magazine template renders", () => {
    expect(
      shownSections([...order], { status: "ready", template: "magazine" }),
    ).toEqual(["categories", "carousel", "ticker", "featured"]);
  });

  it("drops the Magazine-only sections on Minimal, and keeps the shared ones in order", () => {
    expect(
      shownSections([...order], { status: "ready", template: "minimal" }),
    ).toEqual(["carousel", "featured"]);
  });

  it("shows only the sections every template renders while the template is unknown", () => {
    expect(shownSections([...order], { status: "loading" })).toEqual([
      "carousel",
      "featured",
    ]);
  });
});

describe("mergeVisibleOrder", () => {
  it("writes a reordered visible list back into the positions the visible sections held", () => {
    expect(
      mergeVisibleOrder(
        [...order],
        ["carousel", "featured"],
        ["featured", "carousel"],
      ),
    ).toEqual(["categories", "featured", "ticker", "carousel"]);
  });

  it("leaves the full order unchanged when nothing is reordered", () => {
    expect(
      mergeVisibleOrder(
        [...order],
        ["carousel", "featured"],
        ["carousel", "featured"],
      ),
    ).toEqual([...order]);
  });
});
