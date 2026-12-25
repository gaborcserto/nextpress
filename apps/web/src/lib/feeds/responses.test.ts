// @vitest-environment node
import { describe, expect, it } from "vitest";

import { PublicApiError } from "@/lib/content/public-api.server";

import {
  documentResponse,
  unavailableResponse,
  upstreamFailureResponse,
} from "./responses";

describe("documentResponse", () => {
  it("sends the document with its UTF-8 content type and a content-derived ETag", async () => {
    const response = documentResponse(
      new Request("https://site.example/feed"),
      "<rss/>",
      "application/rss+xml",
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe(
      "application/rss+xml; charset=utf-8",
    );
    expect(response.headers.get("Cache-Control")).toBe("no-cache");
    expect(response.headers.get("ETag")).toMatch(/^W\/"[A-Za-z0-9_-]+"$/);
    expect(await response.text()).toBe("<rss/>");
  });

  it("returns the same ETag for the same body and a different one when the content changes", () => {
    const request = new Request("https://site.example/feed");
    const first = documentResponse(request, "a", "text/plain").headers.get(
      "ETag",
    );

    expect(
      documentResponse(request, "a", "text/plain").headers.get("ETag"),
    ).toBe(first);
    expect(
      documentResponse(request, "b", "text/plain").headers.get("ETag"),
    ).not.toBe(first);
  });

  it("answers 304 without a body when If-None-Match matches the current document", async () => {
    const etag = documentResponse(
      new Request("https://site.example/feed"),
      "body",
      "text/plain",
    ).headers.get("ETag");
    const conditional = new Request("https://site.example/feed", {
      headers: { "If-None-Match": `"other", ${etag}` },
    });
    const response = documentResponse(conditional, "body", "text/plain");

    expect(response.status).toBe(304);
    expect(response.headers.get("ETag")).toBe(etag);
    expect(await response.text()).toBe("");
  });

  it("re-sends the document when the validator is stale", () => {
    const stale = new Request("https://site.example/feed", {
      headers: { "If-None-Match": 'W/"stale"' },
    });

    expect(documentResponse(stale, "body", "text/plain").status).toBe(200);
  });
});

describe("unavailableResponse", () => {
  it("is plain text, never cached and kept out of search indexes", () => {
    const response = unavailableResponse(404, "RSS feed is not available");

    expect(response.status).toBe(404);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex");
  });
});

describe("upstreamFailureResponse", () => {
  it("turns a public API failure into 503 rather than an empty document", () => {
    const response = upstreamFailureResponse(
      new PublicApiError(503, "transport"),
    );

    expect(response.status).toBe(503);
  });

  it("rethrows unexpected errors so they are reported, not hidden", () => {
    expect(() => upstreamFailureResponse(new Error("bug"))).toThrow("bug");
  });
});
