import { describe, expect, it } from "vitest";

import { resolvePagePath } from "./page-path";

const rows = [
  { id: "home", slug: "home", layout: "HOME", parentId: null },
  { id: "posts", slug: "posts", layout: "POSTS", parentId: null },
  { id: "parent", slug: "company", layout: "STANDARD", parentId: null },
  { id: "child", slug: "team", layout: "STANDARD", parentId: "parent" },
];

describe("resolvePagePath", () => {
  it("serves the Homepage at the root and every Posts list page at its own /pages URL", () => {
    expect(resolvePagePath("home", rows)).toBe("/");
    expect(resolvePagePath("posts", rows)).toBe("/pages/posts");
  });

  it("resolves nested paths from page hierarchy", () => {
    expect(resolvePagePath("child", rows)).toBe("/company/team");
  });
});
