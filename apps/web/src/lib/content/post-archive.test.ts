import { describe, expect, it } from "vitest";

import {
  archivePageCount,
  archivePageItems,
  getMaxPostsPage,
  parsePostsPage,
} from "./post-archive";

describe("parsePostsPage", () => {
  it.each([
    undefined,
    ["2", "3"],
    "",
    "0",
    "-2",
    "2.5",
    "1e2",
    "100002",
    "99999999999999999999",
  ])("normalizes invalid page value %s to the first page", (value) =>
    expect(parsePostsPage(value)).toBe(1),
  );

  it("accepts bounded positive integer pages", () => {
    expect(parsePostsPage("2")).toBe(2);
    expect(parsePostsPage(String(getMaxPostsPage()))).toBe(getMaxPostsPage());
    expect(parsePostsPage("20002", 5)).toBe(1);
  });
});

describe("archive pagination from exact totals", () => {
  it("counts pages from the API total and never exceeds the offset bound", () => {
    expect(archivePageCount(0, 10)).toBe(0);
    expect(archivePageCount(1, 10)).toBe(1);
    expect(archivePageCount(10, 10)).toBe(1);
    expect(archivePageCount(11, 10)).toBe(2);
    expect(archivePageCount(Number.MAX_SAFE_INTEGER, 10)).toBe(
      getMaxPostsPage(10),
    );
  });

  it("lists pages with gaps and keeps the current page's neighbours", () => {
    expect(archivePageItems(1, 3)).toEqual([1, 2, 3]);
    expect(archivePageItems(1, 20)).toEqual([1, 2, 3, 4, "gap", 20]);
    expect(archivePageItems(10, 20)).toEqual([1, "gap", 9, 10, 11, "gap", 20]);
    expect(archivePageItems(20, 20)).toEqual([1, "gap", 17, 18, 19, 20]);
  });
});
