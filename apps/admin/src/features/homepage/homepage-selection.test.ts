import { describe, expect, it } from "vitest";

import {
  addSelection,
  moveSelection,
  removeSelection,
} from "./homepage-selection";

describe("homepage selection", () => {
  it("prevents duplicate picks and respects the list limit", () => {
    expect(addSelection(["a", "b"], "a", 5)).toEqual({
      ok: false,
      reason: "duplicate",
    });
    expect(addSelection(["a", "b"], "c", 2)).toEqual({
      ok: false,
      reason: "limit",
    });
    expect(addSelection(["a"], "b", 5)).toEqual({ ok: true, ids: ["a", "b"] });
  });

  it("removes only the chosen selection", () => {
    expect(removeSelection(["a", "b", "c"], "b")).toEqual(["a", "c"]);
  });

  it("moves items up and down and ignores moves past the edges", () => {
    expect(moveSelection(["a", "b", "c"], 0, 2)).toEqual(["b", "c", "a"]);
    expect(moveSelection(["a", "b", "c"], 2, 1)).toEqual(["a", "c", "b"]);
    expect(moveSelection(["a", "b"], 0, -1)).toEqual(["a", "b"]);
    expect(moveSelection(["a", "b"], 1, 1)).toEqual(["a", "b"]);
  });
});
