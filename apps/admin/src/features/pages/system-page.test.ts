import { describe, expect, it } from "vitest";

import { isSystemPage } from "./system-page";

describe("isSystemPage", () => {
  it("recognizes only the Homepage as a system page", () => {
    expect(isSystemPage("HOME")).toBe(true);
  });

  it("does not classify ordinary pages, Posts list pages or a page slugged posts as system pages", () => {
    expect(isSystemPage("STANDARD")).toBe(false);
    expect(isSystemPage("POSTS")).toBe(false);
    expect(isSystemPage(undefined)).toBe(false);
  });
});
