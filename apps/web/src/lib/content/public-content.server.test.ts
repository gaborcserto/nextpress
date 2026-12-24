import {
  apiRequestId,
  newRequestId,
  renderRequestIdHeader,
  requestIdHeader,
} from "@nextpress/shared/request-correlation";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PublicApiError } from "./public-api.server";
import {
  getPublishedPage,
  getPublishedTaxonomyPosts,
  getPublishedTags,
  getPublishedPost,
  getPublishedPosts,
  getPublicPageNavigation,
  normalizePublicListPagination,
} from "./public-content.server";

const { notFound } = vi.hoisted(() => ({
  notFound: vi.fn(() => {
    throw new Error("NOT_FOUND");
  }),
}));
vi.mock("next/navigation", () => ({ notFound }));

const request = vi.fn();

describe("normalizePublicListPagination", () => {
  it("preserves defaults, floors values, and clamps page bounds", () => {
    expect(normalizePublicListPagination()).toEqual({ limit: 10, offset: 0 });
    expect(normalizePublicListPagination({ limit: 2.8, offset: 3.9 })).toEqual({
      limit: 2,
      offset: 3,
    });
    expect(
      normalizePublicListPagination({ limit: 500, offset: 1_000_000 }),
    ).toEqual({
      limit: 50,
      offset: 100_000,
    });
    expect(
      normalizePublicListPagination({ limit: NaN, offset: Infinity }),
    ).toEqual({
      limit: 10,
      offset: 0,
    });
  });
});
const requestHeaders = vi.hoisted(() => vi.fn());
vi.mock("next/headers", () => ({ headers: requestHeaders }));

beforeEach(() => {
  requestHeaders.mockResolvedValue(new Headers());
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", request);
  request.mockReset();
  vi.stubEnv("API_INTERNAL_ORIGIN", "http://api.test:49102");
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const post = {
  slug: "hello",
  title: "Hello",
  summary: "Summary",
  publishedAt: "2025-01-01T00:00:00.000Z",
  author: { name: "Author" },
  taxonomies: [],
  content: {
    version: 1,
    blocks: [{ type: "paragraph", children: [{ text: "Hello" }] }],
  },
  cover: null,
};

describe("public HTTP content", () => {
  it("logs redacted failure classification without upstream error details", async () => {
    request.mockRejectedValue(new Error("private-connection-details"));
    await expect(getPublishedPosts()).rejects.toThrow(
      "temporarily unavailable",
    );
    const outgoing = new Headers(request.mock.lastCall?.[1].headers);
    expect(JSON.parse(vi.mocked(console.error).mock.calls[0][0])).toMatchObject(
      {
        event: "public.upstream.failed",
        code: "transport",
        status: 503,
        level: "error",
        requestId: outgoing.get(requestIdHeader),
      },
    );
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(
      "private-connection-details",
    );
  });

  it("propagates the same signed render ID to multiple API reads", async () => {
    vi.stubEnv(
      "NEXTPRESS_REQUEST_CORRELATION_SECRET",
      "test-shared-correlation-key-at-least-32-bytes",
    );
    const requestId = newRequestId();
    requestHeaders.mockResolvedValue(
      new Headers({ [renderRequestIdHeader]: requestId }),
    );
    request.mockResolvedValueOnce(Response.json(post));
    request.mockResolvedValueOnce(Response.json({ header: [], footer: [] }));

    await Promise.all([getPublishedPost("hello"), getPublicPageNavigation()]);

    expect(
      request.mock.calls.map(([, init]) =>
        apiRequestId(new Headers(init.headers)),
      ),
    ).toEqual([requestId, requestId]);
  });
  it.each([getPublishedPage, getPublishedPost])(
    "validates delivery content and sends anonymous uncached requests",
    async (read) => {
      request.mockResolvedValue(Response.json(post));
      expect(await read("hello")).toEqual(post);
      expect(request).toHaveBeenCalledWith(
        expect.stringMatching(
          /http:\/\/api.test:49102\/api\/public\/(posts|pages)\/hello/,
        ),
        expect.objectContaining({
          credentials: "omit",
          cache: "no-store",
          redirect: "error",
          signal: expect.any(AbortSignal),
        }),
      );
    },
  );
  it("only maps a detail 404 to missing content", async () => {
    request.mockResolvedValue(new Response(null, { status: 404 }));
    expect(await getPublishedPage("missing")).toBeNull();
    await expect(getPublishedPosts()).rejects.toMatchObject({ status: 404 });
  });
  it.each([401, 500, 503])("preserves upstream failure %i", async (status) => {
    request.mockResolvedValue(new Response(null, { status }));
    await expect(getPublishedPost("hello")).rejects.toMatchObject({
      status,
      code: "upstream",
    });
    expect(request).toHaveBeenCalledTimes(1);
  });
  it("answers a private or draft upstream 403 with not-found, never a 403", async () => {
    notFound.mockClear();
    request.mockResolvedValue(new Response(null, { status: 403 }));
    await expect(getPublishedPost("hello")).rejects.toThrow("NOT_FOUND");
    expect(notFound).toHaveBeenCalledOnce();
    expect(request).toHaveBeenCalledTimes(1);
  });
  it("rejects private fields and malformed rich documents", async () => {
    for (const body of [
      { ...post, author: { name: "Author", email: "private" } },
      { ...post, content: { version: 2 } },
    ]) {
      request.mockResolvedValue(Response.json(body));
      await expect(getPublishedPost("hello")).rejects.toMatchObject({
        code: "contract",
      });
    }
  });
  it("reports outages without leaking upstream details or retrying", async () => {
    request.mockRejectedValue(new Error("secret upstream address"));
    await expect(getPublishedPost("hello")).rejects.toBeInstanceOf(
      PublicApiError,
    );
    expect(request).toHaveBeenCalledTimes(1);
  });
  it.each(["UPPER", "bad/slug", "%2f", " padded "])(
    "does not request invalid slug %s",
    async (slug) => {
      expect(await getPublishedPage(slug)).toBeNull();
      expect(request).not.toHaveBeenCalled();
    },
  );
  it("bounds pagination before sending it", async () => {
    request.mockImplementation(async () =>
      Response.json({ posts: [], hasMore: false, total: 0 }),
    );
    await getPublishedPosts({ limit: 500, offset: 1_000_000 });
    expect(request.mock.lastCall?.[0]).toContain("limit=50&offset=100000");
    await getPublishedPosts({ limit: NaN, offset: NaN });
    expect(request.mock.lastCall?.[0]).toContain("limit=10&offset=0");
  });
  it("reads navigation over the public endpoint", async () => {
    request.mockResolvedValue(Response.json({ header: [], footer: [] }));
    expect(await getPublicPageNavigation()).toEqual({ header: [], footer: [] });
  });
});
it.each([
  { type: "PRIVATE", slug: "internal", name: "Hidden" },
  { type: "TAG", slug: "tag", name: "Tag", internalId: "secret" },
  { type: "CATEGORY", slug: "category", name: 42 },
])(
  "rejects invalid or internal taxonomy data %j at the public boundary",
  async (taxonomy) => {
    request.mockResolvedValue(
      Response.json({ ...post, taxonomies: [taxonomy] }),
    );
    await expect(getPublishedPost("hello")).rejects.toMatchObject({
      code: "contract",
    });
  },
);

it("validates taxonomy responses and rejects invalid slugs before fetching", async () => {
  expect(await getPublishedTaxonomyPosts("TAG", "../bad", 2, 0)).toBeNull();
  expect(request).not.toHaveBeenCalled();
  const batch = {
    taxonomy: { type: "TAG", slug: "news", name: "News" },
    posts: [],
    hasMore: false,
    total: 0,
  };
  request.mockResolvedValueOnce(Response.json(batch));
  expect(await getPublishedTaxonomyPosts("TAG", "news", 2, 0)).toEqual(batch);
  expect(request.mock.lastCall?.[0]).toContain(
    "taxonomies/TAG/news?limit=2&offset=0",
  );
  request.mockResolvedValueOnce(
    Response.json({
      ...batch,
      taxonomy: { ...batch.taxonomy, id: "internal" },
    }),
  );
  await expect(
    getPublishedTaxonomyPosts("TAG", "news", 2, 0),
  ).rejects.toMatchObject({ code: "contract" });
});

it("bounds the global public tag request and validates its contract", async () => {
  request.mockResolvedValueOnce(
    Response.json({
      tags: [{ type: "TAG", slug: "news", name: "News", postCount: 1 }],
      hasMore: false,
      total: 1,
    }),
  );
  expect(
    await getPublishedTags({ limit: 100, offset: 1_000_000 }),
  ).toMatchObject({ tags: [{ slug: "news" }] });
  expect(request.mock.lastCall?.[0]).toContain("tags?limit=50&offset=100000");
  request.mockResolvedValueOnce(
    Response.json({
      tags: [{ type: "TAG", slug: "../bad", name: "Bad", postCount: 1 }],
      hasMore: false,
      total: 1,
    }),
  );
  await expect(getPublishedTags()).rejects.toMatchObject({ code: "contract" });
});
