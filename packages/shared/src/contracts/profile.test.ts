import { describe, expect, it } from "vitest";

import { ProfileUpdateSchema } from "./profile";

describe("ProfileUpdateSchema", () => {
  it("rejects fields that are not editable profile data, so a request cannot set roles or identities", () => {
    expect(
      ProfileUpdateSchema.safeParse({ name: "Ada", roleName: "ADMIN" }).success,
    ).toBe(false);
    expect(
      ProfileUpdateSchema.safeParse({ email: "other@example.test" }).success,
    ).toBe(false);
    expect(
      ProfileUpdateSchema.safeParse({ image: "https://x.test/a.png" }).success,
    ).toBe(false);
  });

  it("stores blank personal fields as null, so clearing a field reads as empty", () => {
    expect(
      ProfileUpdateSchema.parse({
        firstName: "   ",
        lastName: "",
        website: " ",
        biography: "",
      }),
    ).toEqual({
      firstName: null,
      lastName: null,
      website: null,
      biography: null,
    });
  });

  it("trims names and accepts only http and https websites", () => {
    expect(ProfileUpdateSchema.parse({ firstName: "  Ada  " })).toEqual({
      firstName: "Ada",
    });
    expect(
      ProfileUpdateSchema.parse({ website: " https://ada.test/blog " }),
    ).toEqual({ website: "https://ada.test/blog" });
    expect(
      ProfileUpdateSchema.safeParse({ website: "javascript:alert(1)" }).success,
    ).toBe(false);
    expect(ProfileUpdateSchema.safeParse({ website: "ada.test" }).success).toBe(
      false,
    );
  });

  it("enforces the length limits of each field", () => {
    expect(
      ProfileUpdateSchema.safeParse({ firstName: "a".repeat(101) }).success,
    ).toBe(false);
    expect(
      ProfileUpdateSchema.safeParse({ lastName: "a".repeat(100) }).success,
    ).toBe(true);
    expect(
      ProfileUpdateSchema.safeParse({ biography: "b".repeat(2001) }).success,
    ).toBe(false);
    expect(
      ProfileUpdateSchema.safeParse({
        website: `https://a.test/${"p".repeat(2048)}`,
      }).success,
    ).toBe(false);
  });

  it("keeps the display name rules: it is required when provided", () => {
    expect(ProfileUpdateSchema.safeParse({ name: "   " }).success).toBe(false);
    expect(ProfileUpdateSchema.parse({ name: "  Ada Byron  " })).toEqual({
      name: "Ada Byron",
    });
  });

  it("accepts a local avatar reference or its removal", () => {
    expect(ProfileUpdateSchema.parse({ avatarMediaId: "cm123" })).toEqual({
      avatarMediaId: "cm123",
    });
    expect(ProfileUpdateSchema.parse({ avatarMediaId: null })).toEqual({
      avatarMediaId: null,
    });
  });
});
