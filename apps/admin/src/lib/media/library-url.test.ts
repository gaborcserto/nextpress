import { describe, expect, it } from "vitest";

import { libraryMediaUrl } from "./library-url";

describe("libraryMediaUrl", () => {
  it("serves a library asset recorded as /media/<id> through the Admin API route", () => {
    expect(libraryMediaUrl("/media/cmx0cover0000000000000001")).toBe(
      "/api/media/cmx0cover0000000000000001",
    );
  });

  it("leaves provider avatars, external images and nested paths unchanged", () => {
    expect(libraryMediaUrl("https://lh3.example.test/photo.png")).toBe(
      "https://lh3.example.test/photo.png",
    );
    expect(libraryMediaUrl("/uploads/legacy.webp")).toBe(
      "/uploads/legacy.webp",
    );
    expect(libraryMediaUrl("/media/a/b")).toBe("/media/a/b");
  });
});
