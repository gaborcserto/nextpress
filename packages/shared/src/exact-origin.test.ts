import { describe, expect, it } from "vitest";

import { parseExactOrigin } from "./exact-origin";

describe("parseExactOrigin", () => {
  it.each([
    ["https://admin.example.test/admin", "https://admin.example.test"],
    ["https://admin.example.test:8443", "https://admin.example.test:8443"],
    ["http://localhost:49101", "http://localhost:49101"],
    ["http://127.0.0.1:49101", "http://127.0.0.1:49101"],
  ])("returns the exact origin of %s", (value, origin) => {
    expect(parseExactOrigin(value, { production: true })).toBe(origin);
  });

  it.each([
    "https://*.example.test",
    "https://user:secret@admin.example.test",
    "ftp://admin.example.test",
    "javascript:alert(1)",
    "not a url",
  ])("rejects %s in every environment", (value) => {
    expect(() => parseExactOrigin(value, { production: false })).toThrow(
      "Invalid exact origin",
    );
  });

  it("rejects plain HTTP to a non-loopback host only in production", () => {
    expect(() =>
      parseExactOrigin("http://admin.example.test", { production: true }),
    ).toThrow("Invalid exact origin");
    expect(
      parseExactOrigin("http://admin.example.test", { production: false }),
    ).toBe("http://admin.example.test");
  });
});
