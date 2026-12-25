import { describe, expect, it } from "vitest";

import {
  embedFrameOrigins,
  embedFrameSource,
  embedPresentation,
  parseEmbedUrl,
  type EmbedReference,
} from "./embed-providers";

function parsed(input: string): EmbedReference {
  const result = parseEmbedUrl(input);

  if (!result.ok) {
    throw new Error(`Expected ${input} to parse, got ${result.error}`);
  }

  return result.embed;
}

describe("parseEmbedUrl provider detection", () => {
  it.each([
    [
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s",
      "youtube",
      "video",
      "dQw4w9WgXcQ",
    ],
    [
      "https://youtu.be/dQw4w9WgXcQ?si=share",
      "youtube",
      "video",
      "dQw4w9WgXcQ",
    ],
    [
      "https://m.youtube.com/embed/dQw4w9WgXcQ",
      "youtube",
      "video",
      "dQw4w9WgXcQ",
    ],
    [
      "https://www.youtube.com/shorts/dQw4w9WgXcQ",
      "youtube",
      "short",
      "dQw4w9WgXcQ",
    ],
    ["https://vimeo.com/76979871", "vimeo", "video", "76979871"],
    ["https://player.vimeo.com/video/76979871", "vimeo", "video", "76979871"],
    [
      "https://open.spotify.com/intl-hu/track/4uLU6hMCjMI75M1A2tKUQC",
      "spotify",
      "track",
      "4uLU6hMCjMI75M1A2tKUQC",
    ],
    [
      "https://open.spotify.com/album/4uLU6hMCjMI75M1A2tKUQC",
      "spotify",
      "album",
      "4uLU6hMCjMI75M1A2tKUQC",
    ],
    [
      "https://soundcloud.com/forss/flickermood",
      "soundcloud",
      "track",
      "forss/flickermood",
    ],
    [
      "https://soundcloud.com/forss/sets/soulhack",
      "soundcloud",
      "playlist",
      "forss/sets/soulhack",
    ],
    [
      "https://bsky.app/profile/bsky.app/post/3kh2zb3qxyz2l",
      "bluesky",
      "post",
      "bsky.app/3kh2zb3qxyz2l",
    ],
    [
      "https://www.tiktok.com/@scout2015/video/6718335390845095686",
      "tiktok",
      "video",
      "scout2015/6718335390845095686",
    ],
    [
      "https://www.linkedin.com/feed/update/urn:li:share:6976543210987654321/",
      "linkedin",
      "post",
      "share:6976543210987654321",
    ],
    [
      "https://www.linkedin.com/posts/jane-doe_hiring-activity-7123456789012345678-AbCd",
      "linkedin",
      "post",
      "activity:7123456789012345678",
    ],
    [
      "https://www.facebook.com/nasa/posts/pfbid0abc123",
      "facebook",
      "post",
      "nasa/posts/pfbid0abc123",
    ],
    [
      "https://www.facebook.com/watch/?v=10153231379946729",
      "facebook",
      "video",
      "watch?v=10153231379946729",
    ],
    [
      "https://www.instagram.com/p/CxYz_12ab/",
      "instagram",
      "post",
      "p/CxYz_12ab",
    ],
    [
      "https://www.instagram.com/reel/CxYz_12ab/?igsh=abc",
      "instagram",
      "reel",
      "reel/CxYz_12ab",
    ],
    [
      "https://x.com/NASA/status/1234567890123456789",
      "x",
      "post",
      "NASA/status/1234567890123456789",
    ],
    [
      "https://twitter.com/NASA/status/1234567890123456789",
      "x",
      "post",
      "NASA/status/1234567890123456789",
    ],
    [
      "https://www.threads.net/@zuck/post/C1abcDEF_gh",
      "threads",
      "post",
      "@zuck/post/C1abcDEF_gh",
    ],
  ])("detects %s as %s %s", (input, provider, kind, contentId) => {
    expect(parsed(input)).toMatchObject({ provider, kind, contentId });
  });

  it("reads a bare host as HTTPS", () => {
    expect(parsed("youtu.be/dQw4w9WgXcQ").url).toBe(
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    );
  });

  it("trims surrounding whitespace before parsing", () => {
    expect(parsed("   https://vimeo.com/76979871  ").provider).toBe("vimeo");
  });
});

describe("parseEmbedUrl canonical form", () => {
  it.each([
    "https://youtu.be/dQw4w9WgXcQ",
    "https://www.youtube.com/shorts/dQw4w9WgXcQ",
    "https://player.vimeo.com/video/76979871",
    "https://open.spotify.com/playlist/4uLU6hMCjMI75M1A2tKUQC",
    "https://soundcloud.com/forss/sets/soulhack",
    "https://bsky.app/profile/did:plc:abcdefghijklmnopqrstuvwx/post/3kh2zb3qxyz2l",
    "https://www.tiktok.com/@scout2015/video/6718335390845095686",
    "https://www.linkedin.com/posts/jane-doe_hiring-activity-7123456789012345678-AbCd",
    "https://www.facebook.com/watch/?v=10153231379946729",
    "https://www.instagram.com/reel/CxYz_12ab/",
    "https://x.com/NASA/status/1234567890123456789",
    "https://www.threads.com/@zuck/post/C1abcDEF_gh",
  ])("parses the canonical form of %s to itself", (input) => {
    const first = parsed(input);
    const second = parsed(first.url);

    expect(second).toEqual(first);
  });

  it("removes tracking parameters and fragments from the stored address", () => {
    expect(
      parsed("https://www.youtube.com/watch?v=dQw4w9WgXcQ&utm_source=x#t=10")
        .url,
    ).toBe("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  });
});

describe("parseEmbedUrl rejections", () => {
  it.each([
    ["", "empty"],
    ["   ", "empty"],
    [`https://www.youtube.com/watch?v=${"a".repeat(2100)}`, "too-long"],
    ["http://www.youtube.com/watch?v=dQw4w9WgXcQ", "insecure-protocol"],
    ["javascript:alert(1)", "invalid-url"],
    ["data:text/html,<script>alert(1)</script>", "invalid-url"],
    ["ftp://www.youtube.com/watch?v=dQw4w9WgXcQ", "invalid-url"],
    ["https://user:pass@www.youtube.com/watch?v=dQw4w9WgXcQ", "invalid-url"],
    ["https://www.youtube.com:8443/watch?v=dQw4w9WgXcQ", "invalid-url"],
    [
      "https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ",
      "unsupported-provider",
    ],
    ["https://evil-youtube.com/watch?v=dQw4w9WgXcQ", "unsupported-provider"],
    ["https://127.0.0.1/watch?v=dQw4w9WgXcQ", "unsupported-provider"],
    ["https://example.com/embed/dQw4w9WgXcQ", "unsupported-provider"],
    ["https://www.youtube.com/@somechannel", "unsupported-content"],
    ["https://www.youtube.com/watch?v=short", "unsupported-content"],
    ["https://vimeo.com/76979871/abcdef12", "unsupported-content"],
    [
      "https://open.spotify.com/show/4uLU6hMCjMI75M1A2tKUQC",
      "unsupported-content",
    ],
    ["https://soundcloud.com/discover", "unsupported-content"],
    ["https://bsky.app/profile/alice.example.com", "unsupported-content"],
    ["https://www.tiktok.com/t/ZTabc123/", "unsupported-content"],
    ["https://www.instagram.com/p/%E0%A4%A/", "unsupported-content"],
    ["not a url at all", "invalid-url"],
    [
      '<iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ"></iframe>',
      "invalid-url",
    ],
  ])("rejects %j with %s", (input, error) => {
    expect(parseEmbedUrl(input)).toEqual({ ok: false, error });
  });
});

describe("embed frame sources and presentation", () => {
  it("builds the YouTube frame from the validated identifier with the privacy-enhanced host", () => {
    const embed = parsed("https://youtu.be/dQw4w9WgXcQ");

    expect(embedFrameSource(embed)).toBe(
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0",
    );
    expect(embedPresentation(embed)).toEqual({ type: "landscape" });
  });

  it("uses portrait presentation for Shorts and TikTok videos", () => {
    expect(
      embedPresentation(parsed("https://www.youtube.com/shorts/dQw4w9WgXcQ")),
    ).toEqual({
      type: "portrait",
    });
    expect(
      embedPresentation(
        parsed("https://www.tiktok.com/@scout2015/video/6718335390845095686"),
      ),
    ).toEqual({ type: "portrait" });
  });

  it("sizes Spotify tracks and albums differently and declares the provider's minimum width", () => {
    expect(
      embedPresentation(
        parsed("https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC"),
      ),
    ).toEqual({
      type: "fixed",
      heightPx: 152,
      minWidthPx: 280,
    });
    expect(
      embedPresentation(
        parsed("https://open.spotify.com/album/4uLU6hMCjMI75M1A2tKUQC"),
      ),
    ).toEqual({
      type: "fixed",
      heightPx: 352,
      minWidthPx: 280,
    });
  });

  it("does not expose a frame for providers shown as links", () => {
    for (const url of [
      "https://www.facebook.com/nasa/posts/pfbid0abc123",
      "https://www.instagram.com/p/CxYz_12ab/",
      "https://x.com/NASA/status/1234567890123456789",
      "https://www.threads.net/@zuck/post/C1abcDEF_gh",
    ]) {
      const embed = parsed(url);

      expect(embedFrameSource(embed)).toBeNull();
      expect(embedPresentation(embed)).toEqual({ type: "link" });
    }
  });

  it("never turns the stored address into a frame source", () => {
    const embed = parsed("https://soundcloud.com/forss/flickermood");
    const source = embedFrameSource({
      ...embed,
      url: "https://evil.example/frame",
    });

    expect(source).toContain(
      encodeURIComponent("https://soundcloud.com/forss/flickermood"),
    );
    expect(source).not.toContain("evil.example");
  });

  it("limits the Content Security Policy frame origins to frame-capable providers", () => {
    expect([...embedFrameOrigins].sort()).toEqual(
      [
        "https://embed.bsky.app",
        "https://open.spotify.com",
        "https://player.vimeo.com",
        "https://w.soundcloud.com",
        "https://www.tiktok.com",
        "https://www.youtube-nocookie.com",
      ].sort(),
    );
  });
});

describe("LinkedIn classification", () => {
  it("shows a LinkedIn post as a link card, because genuine embedding is unverified", () => {
    const embed = parsed(
      "https://www.linkedin.com/feed/update/urn:li:activity:7123456789012345678/",
    );

    expect(embedPresentation(embed)).toEqual({ type: "link" });
    expect(embedFrameSource(embed)).toBeNull();
  });
});

describe("Bluesky framing", () => {
  it("shows a handle-based post as a link, because the embed host accepts only a DID", () => {
    const embed = parsed(
      "https://bsky.app/profile/bsky.app/post/3kh2zb3qxyz2l",
    );

    expect(embedFrameSource(embed)).toBeNull();
    expect(embedPresentation(embed)).toEqual({ type: "link" });
  });

  it("frames a DID-based post from the validated actor and record key", () => {
    const embed = parsed(
      "https://bsky.app/profile/did:plc:4dtbz2ivhp5app3sbntcccxc/post/3n5bsz26p2h22",
    );

    expect(embedFrameSource(embed)).toBe(
      "https://embed.bsky.app/embed/did:plc:4dtbz2ivhp5app3sbntcccxc/app.bsky.feed.post/3n5bsz26p2h22",
    );
    expect(embedPresentation(embed)).toEqual({
      type: "fixed",
      heightPx: 480,
      minWidthPx: 300,
    });
  });
});
