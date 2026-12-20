import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  usePathname: () => "/en/posts/story-c",
}));

import {
  isArticlePath,
  readListingEntry,
  setScrollRestore,
  clearScrollRestore,
  readScrollRestore,
  writeListingEntry,
} from "./reader-session";
import { ReaderClose } from "../ReaderClose/ReaderClose";

beforeEach(() => {
  window.sessionStorage.clear();
  push.mockReset();
});

describe("reader session entries", () => {
  it("keeps the listing href and scroll position it was written with", () => {
    writeListingEntry({ href: "/en/?page=2", scrollY: 700 });

    expect(readListingEntry()).toEqual({ href: "/en/?page=2", scrollY: 700 });
  });

  it("ignores stored values that are not same-site listing entries", () => {
    for (const value of [
      { href: "//evil.example", scrollY: 1 },
      { href: "/en/", scrollY: -1 },
      { href: "/en/", scrollY: "700" },
      "not an object",
    ]) {
      window.sessionStorage.setItem("np-reader-entry", JSON.stringify(value));

      expect(readListingEntry()).toBeNull();
    }
  });

  it("reads a saved scroll position only for the listing it belongs to, until cleared", () => {
    setScrollRestore({ href: "/en/", scrollY: 640 });

    expect(readScrollRestore("/en/posts")).toBeNull();
    expect(readScrollRestore("/en/")).toBe(640);
    expect(readScrollRestore("/en/")).toBe(640);

    clearScrollRestore();

    expect(readScrollRestore("/en/")).toBeNull();
  });

  it("recognises story pages but not listings, with or without a locale", () => {
    expect(isArticlePath("/en/posts/story-c")).toBe(true);
    expect(isArticlePath("/hu/posts/story-c")).toBe(true);
    expect(isArticlePath("/en/posts")).toBe(false);
    expect(isArticlePath("/en/categories/culture")).toBe(false);
    expect(isArticlePath("/en/posts/story-c/extra")).toBe(false);
  });
});

describe("ReaderClose origin behaviour", () => {
  it("returns to the recorded listing at its scroll position after several article hops", () => {
    // Home is recorded once; articles A and B never overwrite it.
    writeListingEntry({ href: "/en/", scrollY: 700 });

    render(
      <ReaderClose href="/posts">
        <span>Close article</span>
      </ReaderClose>,
    );

    fireEvent.click(screen.getByRole("link", { name: "Close article" }));

    expect(readScrollRestore("/en/")).toBe(700);
    expect(push).toHaveBeenCalledWith("/en/");
  });

  it("falls back to the story list when no listing was recorded", () => {
    vi.useFakeTimers();

    render(
      <ReaderClose href="/en/posts">
        <span>Close article</span>
      </ReaderClose>,
    );

    fireEvent.click(screen.getByRole("link", { name: "Close article" }));
    vi.advanceTimersByTime(300);

    expect(push).toHaveBeenCalledWith("/en/posts");
    vi.useRealTimers();
  });
});
