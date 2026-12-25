/**
 * Provider registry for embedded public content. Admin, the API schema and the public renderer
 * all read it, so a URL is accepted, stored and rendered under the same rules. A frame source is
 * built only from a fixed provider template and a validated content identifier; the stored URL is
 * never used as an iframe address.
 */

export const embedKinds = [
  "video",
  "short",
  "track",
  "playlist",
  "album",
  "episode",
  "post",
  "reel",
] as const;
export type EmbedKind = (typeof embedKinds)[number];

export const embedProviderIds = [
  "youtube",
  "vimeo",
  "spotify",
  "soundcloud",
  "bluesky",
  "tiktok",
  "linkedin",
  "facebook",
  "instagram",
  "x",
  "threads",
] as const;
export type EmbedProviderId = (typeof embedProviderIds)[number];

export const embedAlignments = ["left", "center", "right"] as const;
export type EmbedAlignment = (typeof embedAlignments)[number];

export type EmbedErrorCode =
  | "empty"
  | "too-long"
  | "invalid-url"
  | "insecure-protocol"
  | "unsupported-provider"
  | "unsupported-content";

export type EmbedReference = {
  provider: EmbedProviderId;
  kind: EmbedKind;
  /** The canonical public address; parsing it again returns the same reference. */
  url: string;
  /** Provider-specific identifier, already validated by the provider's pattern. */
  contentId: string;
};

/**
 * How an embed occupies its column. `fixed` heights exist because a provider does not report its
 * content height to the page; `minWidthPx` is the narrowest width the provider renders at.
 */
export type EmbedPresentation =
  | { type: "link" }
  | { type: "landscape" }
  | { type: "portrait" }
  | { type: "fixed"; heightPx: number; minWidthPx?: number };

type Match = { kind: EmbedKind; contentId: string };

type FrameDefinition = {
  origin: string;
  source: (embed: EmbedReference) => string;
  presentation: (kind: EmbedKind) => EmbedPresentation;
  /** Narrows the references a provider can frame; the others are shown as links. */
  supports?: (embed: Pick<EmbedReference, "contentId">) => boolean;
};

type ProviderDefinition = {
  name: string;
  hosts: readonly string[];
  match: (url: URL, segments: readonly string[]) => Match | null;
  canonical: (match: Match) => string;
  frame: FrameDefinition | null;
};

const youtubeIdPattern = /^[A-Za-z0-9_-]{11}$/;
const numericIdPattern = /^\d{1,25}$/;
const handlePattern =
  /^(?=.{1,253}$)[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;
const didPattern = /^did:[a-z]+:[A-Za-z0-9._:%-]{1,240}$/;
const recordKeyPattern = /^[A-Za-z0-9._~-]{1,100}$/;
const slugPattern = /^[A-Za-z0-9_-]{1,64}$/;
const base62Pattern = /^[A-Za-z0-9]{22}$/;
const shortcodePattern = /^[A-Za-z0-9_-]{5,30}$/;
const xHandlePattern = /^[A-Za-z0-9_]{1,15}$/;
/** A bare host, with an optional path, and no scheme. */
const bareHostPattern = /^[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+(?:\/|$)/;

/** SoundCloud paths whose first segment is a site section, not a user. */
const soundCloudReservedSegments = new Set([
  "charts",
  "discover",
  "imprint",
  "jobs",
  "mobile",
  "popular",
  "search",
  "settings",
  "stream",
  "terms-of-use",
  "upload",
  "you",
]);

const spotifyTypeKinds = {
  track: "track",
  album: "album",
  playlist: "playlist",
  episode: "episode",
} as const;

function matchesPattern(pattern: RegExp, value: string | undefined) {
  return value !== undefined && pattern.test(value);
}

/** Maps the parsed provider path to a kind and identifier, or null when the path is not a content page. */
const providers: Record<EmbedProviderId, ProviderDefinition> = {
  youtube: {
    name: "YouTube",
    hosts: ["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"],
    match(url, [first, second]) {
      if (url.hostname === "youtu.be") {
        return matchesPattern(youtubeIdPattern, first)
          ? { kind: "video", contentId: first ?? "" }
          : null;
      }

      if (first === "watch") {
        const id = url.searchParams.get("v") ?? "";

        return youtubeIdPattern.test(id)
          ? { kind: "video", contentId: id }
          : null;
      }

      if (!matchesPattern(youtubeIdPattern, second)) {
        return null;
      }

      if (first === "embed" || first === "live") {
        return { kind: "video", contentId: second ?? "" };
      }

      return first === "shorts"
        ? { kind: "short", contentId: second ?? "" }
        : null;
    },
    canonical: ({ kind, contentId }) =>
      kind === "short"
        ? `https://www.youtube.com/shorts/${contentId}`
        : `https://www.youtube.com/watch?v=${contentId}`,
    frame: {
      origin: "https://www.youtube-nocookie.com",
      source: ({ contentId }) =>
        `https://www.youtube-nocookie.com/embed/${contentId}?rel=0`,
      presentation: (kind) =>
        kind === "short" ? { type: "portrait" } : { type: "landscape" },
    },
  },
  vimeo: {
    name: "Vimeo",
    hosts: ["vimeo.com", "www.vimeo.com", "player.vimeo.com"],
    match(_url, segments) {
      const [first, second, third] = segments;

      if (segments.length === 1 && matchesPattern(numericIdPattern, first)) {
        return { kind: "video", contentId: first ?? "" };
      }

      if (
        first === "video" &&
        segments.length === 2 &&
        matchesPattern(numericIdPattern, second)
      ) {
        return { kind: "video", contentId: second ?? "" };
      }

      if (
        first === "channels" &&
        segments.length === 3 &&
        matchesPattern(slugPattern, second) &&
        matchesPattern(numericIdPattern, third)
      ) {
        return { kind: "video", contentId: third ?? "" };
      }

      return null;
    },
    canonical: ({ contentId }) => `https://vimeo.com/${contentId}`,
    frame: {
      origin: "https://player.vimeo.com",
      source: ({ contentId }) =>
        `https://player.vimeo.com/video/${contentId}?dnt=1`,
      presentation: () => ({ type: "landscape" }),
    },
  },
  spotify: {
    name: "Spotify",
    hosts: ["open.spotify.com"],
    match(_url, segments) {
      const parts = segments[0]?.startsWith("intl-")
        ? segments.slice(1)
        : segments;
      const [type, id] = parts;

      if (parts.length !== 2 || !matchesPattern(base62Pattern, id)) {
        return null;
      }

      const kind =
        type && Object.hasOwn(spotifyTypeKinds, type)
          ? spotifyTypeKinds[type as keyof typeof spotifyTypeKinds]
          : null;

      return kind ? { kind, contentId: id ?? "" } : null;
    },
    canonical: ({ kind, contentId }) =>
      `https://open.spotify.com/${kind}/${contentId}`,
    frame: {
      origin: "https://open.spotify.com",
      source: ({ kind, contentId }) =>
        `https://open.spotify.com/embed/${kind}/${contentId}`,
      presentation: (kind) => ({
        type: "fixed",
        heightPx: kind === "track" || kind === "episode" ? 152 : 352,
        minWidthPx: 280,
      }),
    },
  },
  soundcloud: {
    name: "SoundCloud",
    hosts: ["soundcloud.com", "www.soundcloud.com", "m.soundcloud.com"],
    match(_url, [user, second, third]) {
      if (
        !matchesPattern(slugPattern, user) ||
        soundCloudReservedSegments.has(user ?? "")
      ) {
        return null;
      }

      if (second === "sets" && matchesPattern(slugPattern, third)) {
        return { kind: "playlist", contentId: `${user}/sets/${third}` };
      }

      return matchesPattern(slugPattern, second) && third === undefined
        ? { kind: "track", contentId: `${user}/${second}` }
        : null;
    },
    canonical: ({ contentId }) => `https://soundcloud.com/${contentId}`,
    frame: {
      origin: "https://w.soundcloud.com",
      source: ({ contentId }) =>
        `https://w.soundcloud.com/player/?url=${encodeURIComponent(`https://soundcloud.com/${contentId}`)}&auto_play=false&hide_related=true&show_comments=false`,
      presentation: (kind) => ({
        type: "fixed",
        heightPx: kind === "playlist" ? 450 : 166,
        minWidthPx: 300,
      }),
    },
  },
  bluesky: {
    name: "Bluesky",
    hosts: ["bsky.app", "www.bsky.app"],
    match(_url, [first, actor, marker, recordKey]) {
      const validActor =
        matchesPattern(handlePattern, actor) ||
        matchesPattern(didPattern, actor);

      if (first !== "profile" || marker !== "post" || !validActor) {
        return null;
      }

      return matchesPattern(recordKeyPattern, recordKey)
        ? { kind: "post", contentId: `${actor}/${recordKey}` }
        : null;
    },
    canonical: ({ contentId }) =>
      `https://bsky.app/profile/${contentId.replace("/", "/post/")}`,
    frame: {
      origin: "https://embed.bsky.app",
      source: ({ contentId }) => {
        const [actor, recordKey] = contentId.split("/");

        return `https://embed.bsky.app/embed/${actor}/app.bsky.feed.post/${recordKey}`;
      },
      // The embed host accepts only a DID in the path; a handle is rejected, so handle links stay links.
      supports: ({ contentId }) => contentId.startsWith("did:"),
      presentation: () => ({ type: "fixed", heightPx: 480, minWidthPx: 300 }),
    },
  },
  tiktok: {
    name: "TikTok",
    hosts: ["tiktok.com", "www.tiktok.com", "m.tiktok.com"],
    match(_url, [handle, marker, id]) {
      const isHandle = handle?.startsWith("@") ?? false;
      const handleName = isHandle ? handle?.slice(1) : undefined;

      if (
        !isHandle ||
        !matchesPattern(/^[A-Za-z0-9._]{2,24}$/, handleName) ||
        marker !== "video" ||
        !matchesPattern(/^\d{5,25}$/, id)
      ) {
        return null;
      }

      return { kind: "video", contentId: `${handleName}/${id}` };
    },
    canonical: ({ contentId }) => {
      const [handleName, id] = contentId.split("/");

      return `https://www.tiktok.com/@${handleName}/video/${id}`;
    },
    frame: {
      origin: "https://www.tiktok.com",
      source: ({ contentId }) => {
        const [, id] = contentId.split("/");

        return `https://www.tiktok.com/player/v1/${id}`;
      },
      presentation: () => ({ type: "portrait" }),
    },
  },
  linkedin: {
    name: "LinkedIn",
    hosts: ["linkedin.com", "www.linkedin.com"],
    match(_url, segments) {
      const [first, second, third] = segments;

      if (first === "feed" && second === "update" && segments.length === 3) {
        const urn = /^urn:li:(activity|share|ugcPost):(\d{10,25})$/.exec(
          third ?? "",
        );

        return urn ? { kind: "post", contentId: `${urn[1]}:${urn[2]}` } : null;
      }

      if (first === "posts" && segments.length === 2) {
        const activity = /-activity-(\d{10,25})(?:-|$)/.exec(second ?? "");

        return activity
          ? { kind: "post", contentId: `activity:${activity[1]}` }
          : null;
      }

      return null;
    },
    canonical: ({ contentId }) => {
      const [type, id] = contentId.split(":");

      return `https://www.linkedin.com/feed/update/urn:li:${type}:${id}/`;
    },
    // Genuine embedding is unverified: the official embed page could not be found and no live public post was checked, so LinkedIn posts stay link cards.
    frame: null,
  },
  facebook: {
    name: "Facebook",
    hosts: ["facebook.com", "www.facebook.com", "m.facebook.com"],
    match(url, [first, second, third]) {
      const id = url.searchParams.get("v") ?? "";

      if (
        url.pathname.replace(/\/$/, "") === "/watch" &&
        matchesPattern(numericIdPattern, id)
      ) {
        return { kind: "video", contentId: `watch?v=${id}` };
      }

      if (first === "reel" && matchesPattern(numericIdPattern, second)) {
        return { kind: "reel", contentId: `reel/${second}` };
      }

      if (first === "share" && matchesPattern(/^[A-Za-z0-9_-]{4,40}$/, third)) {
        const kinds = { p: "post", v: "video", r: "reel" } as const;

        return Object.hasOwn(kinds, second ?? "")
          ? {
              kind: kinds[second as keyof typeof kinds],
              contentId: `share/${second}/${third}`,
            }
          : null;
      }

      if (
        matchesPattern(/^[A-Za-z0-9.]{1,80}$/, first) &&
        matchesPattern(/^[A-Za-z0-9._:-]{1,120}$/, third)
      ) {
        if (second === "posts") {
          return { kind: "post", contentId: `${first}/posts/${third}` };
        }

        if (second === "videos") {
          return { kind: "video", contentId: `${first}/videos/${third}` };
        }
      }

      return null;
    },
    canonical: ({ contentId }) => `https://www.facebook.com/${contentId}`,
    frame: null,
  },
  instagram: {
    name: "Instagram",
    hosts: ["instagram.com", "www.instagram.com"],
    match(_url, [first, code]) {
      if (!matchesPattern(shortcodePattern, code)) {
        return null;
      }

      if (first === "p") {
        return { kind: "post", contentId: `p/${code}` };
      }

      return first === "reel"
        ? { kind: "reel", contentId: `reel/${code}` }
        : null;
    },
    canonical: ({ contentId }) => `https://www.instagram.com/${contentId}/`,
    frame: null,
  },
  x: {
    name: "X",
    hosts: [
      "x.com",
      "www.x.com",
      "twitter.com",
      "www.twitter.com",
      "mobile.twitter.com",
    ],
    match(_url, [user, marker, id]) {
      return matchesPattern(xHandlePattern, user) &&
        marker === "status" &&
        matchesPattern(/^\d{5,25}$/, id)
        ? { kind: "post", contentId: `${user}/status/${id}` }
        : null;
    },
    canonical: ({ contentId }) => `https://x.com/${contentId}`,
    frame: null,
  },
  threads: {
    name: "Threads",
    hosts: ["threads.net", "www.threads.net", "threads.com", "www.threads.com"],
    match(_url, [user, marker, code]) {
      return matchesPattern(/^@[A-Za-z0-9._]{1,30}$/, user) &&
        marker === "post" &&
        matchesPattern(shortcodePattern, code)
        ? { kind: "post", contentId: `${user}/post/${code}` }
        : null;
    },
    canonical: ({ contentId }) => `https://www.threads.net/${contentId}`,
    frame: null,
  },
};

/** The public address segments, decoded; null when a segment is not valid percent-encoding. */
function segments(url: URL): string[] {
  const decoded: string[] = [];

  for (const raw of url.pathname.split("/")) {
    if (raw === "") {
      continue;
    }

    try {
      decoded.push(decodeURIComponent(raw));
    } catch {
      return [];
    }
  }

  return decoded;
}

export type ParsedEmbedUrl =
  | { ok: true; embed: EmbedReference }
  | { ok: false; error: EmbedErrorCode };

/**
 * Validates a pasted or stored address. Only HTTPS links on the provider's exact hosts that match a
 * public content pattern are accepted; the result carries the canonical address, so parsing it
 * again yields the same reference.
 */
export function parseEmbedUrl(input: string): ParsedEmbedUrl {
  const trimmed = input.trim();

  if (trimmed === "") {
    return { ok: false, error: "empty" };
  }

  if (trimmed.length > 2048) {
    return { ok: false, error: "too-long" };
  }

  // A bare host such as "youtu.be/abc" is read as HTTPS; any other text keeps its own scheme so it is rejected.
  const candidate = bareHostPattern.test(trimmed)
    ? `https://${trimmed}`
    : trimmed;

  let url: URL;

  try {
    url = new URL(candidate);
  } catch {
    return { ok: false, error: "invalid-url" };
  }

  if (url.protocol === "http:") {
    return { ok: false, error: "insecure-protocol" };
  }

  if (url.protocol !== "https:" || url.username || url.password || url.port) {
    return { ok: false, error: "invalid-url" };
  }

  const provider = embedProviderIds.find((id) =>
    providers[id].hosts.includes(url.hostname),
  );

  if (!provider) {
    return { ok: false, error: "unsupported-provider" };
  }

  const match = providers[provider].match(url, segments(url));

  if (!match) {
    return { ok: false, error: "unsupported-content" };
  }

  return {
    ok: true,
    embed: {
      provider,
      kind: match.kind,
      contentId: match.contentId,
      url: providers[provider].canonical(match),
    },
  };
}

/** Stable display name of a provider; brand names are not translated. */
export function embedProviderName(provider: EmbedProviderId): string {
  return providers[provider].name;
}

/** Whether the public page loads this embed in an iframe after the reader asks for it. */
export function embedPresentation(
  embed: Pick<EmbedReference, "provider" | "kind" | "contentId">,
): EmbedPresentation {
  const frame = providers[embed.provider].frame;

  return frame && (frame.supports?.(embed) ?? true)
    ? frame.presentation(embed.kind)
    : { type: "link" };
}

/** The iframe address for a validated reference, or null when the provider is shown as a link. */
export function embedFrameSource(embed: EmbedReference): string | null {
  const frame = providers[embed.provider].frame;

  return frame && (frame.supports?.(embed) ?? true)
    ? frame.source(embed)
    : null;
}

/** Origins the Content Security Policy must allow in `frame-src`; only frame-capable providers appear. */
export const embedFrameOrigins: readonly string[] = [
  ...new Set(
    embedProviderIds.flatMap((id) => {
      const frame = providers[id].frame;

      return frame ? [frame.origin] : [];
    }),
  ),
];
