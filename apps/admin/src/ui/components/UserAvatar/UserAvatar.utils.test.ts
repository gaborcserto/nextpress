import { describe, expect, it } from "vitest";

import { avatarInitials, normalizeAvatarUrl } from "./UserAvatar.utils";

describe("avatar initials", () => {
  it("uses the first and last name words, uppercased", () => {
    expect(avatarInitials("ada lovelace")).toBe("AL");
    expect(avatarInitials("  Grace  Brewster Hopper ")).toBe("GH");
    expect(avatarInitials("Ödön")).toBe("Ö");
  });

  it("falls back to a placeholder without a name", () => {
    expect(avatarInitials(null)).toBe("?");
    expect(avatarInitials("   ")).toBe("?");
  });
});

describe("avatar URL helpers", () => {
  it("adds provider-specific size parameters", () => {
    expect(
      normalizeAvatarUrl("https://avatars.githubusercontent.com/u/1", 64),
    ).toBe("https://avatars.githubusercontent.com/u/1?s=64");
    expect(
      normalizeAvatarUrl("https://cdn.discordapp.com/avatar.png", 64),
    ).toBe("https://cdn.discordapp.com/avatar.png?size=64");
    expect(
      normalizeAvatarUrl("https://pbs.twimg.com/profile.jpg", 40),
    ).toContain("name=small");
    expect(
      normalizeAvatarUrl("https://pbs.twimg.com/profile.jpg", 96),
    ).toContain("name=normal");
    expect(
      normalizeAvatarUrl("https://pbs.twimg.com/profile.jpg", 128),
    ).toContain("name=bigger");
  });

  it("preserves existing provider parameters and unrelated URLs", () => {
    const existing = "https://lh3.googleusercontent.com/a/photo?sz=64";
    expect(normalizeAvatarUrl(existing, 128)).toBe(existing);
    expect(normalizeAvatarUrl("https://example.com/avatar.png", 64)).toBe(
      "https://example.com/avatar.png",
    );
  });
});
