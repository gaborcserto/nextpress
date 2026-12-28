// @vitest-environment node
import SwaggerParser from "@apidevtools/swagger-parser";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { openApiDocument } from "./openapi";

const methods = ["get", "post", "put", "patch", "delete"] as const;
const apiRoot = new URL("../../app/api/", import.meta.url);

describe("OpenAPI contract", () => {
  it("documents compatible validation issues with an optional string identifier", () => {
    expect(openApiDocument.components?.schemas?.Error).toMatchObject({
      type: "object",
      properties: {
        issues: {
          type: "array",
          items: {
            type: "object",
            properties: {
              path: { type: "string", nullable: true },
              message: { type: "string" },
              code: { type: "string" },
            },
            required: ["path", "message"],
          },
        },
      },
      required: ["error"],
    });
  });
  it("validates the complete specification without external reference resolution", async () => {
    const validated = await SwaggerParser.validate(
      structuredClone(openApiDocument),
      {
        resolve: { external: false },
      },
    );
    expect(validated.info.title).toBe("NextPress API");
  });

  it("covers every owned route method and excludes the delegated auth and docs handlers", () => {
    const expected: string[] = [];

    for (const file of readdirSync(apiRoot, {
      recursive: true,
      encoding: "utf8",
    })) {
      if (!file.endsWith("route.ts")) {
        continue;
      }

      const normalized = file.replaceAll("\\", "/");

      if (
        normalized === "auth/[...all]/route.ts" ||
        normalized === "openapi/route.ts"
      ) {
        continue;
      }

      const path = `/api/${normalized.replace(/\/route\.ts$/, "").replace(/\[([^\]]+)\]/g, "{$1}")}`;
      const source = readFileSync(new URL(normalized, apiRoot), "utf8");

      for (const method of methods) {
        if (
          new RegExp(
            `export (?:async )?(?:function|const) ${method.toUpperCase()}\\b`,
          ).test(source)
        ) {
          expected.push(`${method} ${path}`);
        }
      }
    }

    const documented = Object.entries(openApiDocument.paths).flatMap(
      ([path, item]) =>
        methods
          .filter((method) => item?.[method])
          .map((method) => `${method} ${path}`),
    );
    expect(documented.sort()).toEqual(expected.sort());
    expect(existsSync(new URL("ping/route.ts", apiRoot))).toBe(false);
  });

  it("retains session security and the existing authorization/error behavior", () => {
    const read = openApiDocument.paths["/api/pages"]?.get;
    const write = openApiDocument.paths["/api/pages"]?.post;
    expect(read?.security).toContainEqual({});
    expect(write?.security).not.toContainEqual({});
    expect(write?.responses).toHaveProperty("401");
    expect(write?.responses).toHaveProperty("413");
    expect(write?.responses).toHaveProperty("415");
    expect(write?.responses).toHaveProperty("429");
    expect(
      openApiDocument.paths["/api/admin/users"]?.get?.responses,
    ).toHaveProperty("403");
    expect(openApiDocument.components?.securitySchemes).toEqual(
      expect.objectContaining({
        sessionCookie: expect.objectContaining({
          in: "cookie",
          name: "better-auth.session_token",
        }),
        secureSessionCookie: expect.objectContaining({
          in: "cookie",
          name: "__Secure-better-auth.session_token",
        }),
      }),
    );
  });

  it("documents conflict responses on mutating endpoints", () => {
    for (const [path, method] of [
      ["/api/pages/{id}", "delete"],
      ["/api/post/{id}", "delete"],
      ["/api/tags", "post"],
      ["/api/tags", "delete"],
      ["/api/tags/link", "put"],
      ["/api/admin/tags/{id}", "delete"],
      ["/api/media", "post"],
    ] as const) {
      expect(openApiDocument.paths[path]?.[method]?.responses).toHaveProperty(
        "409",
      );
    }
  });

  it("documents image upload body limits and timeout responses", () => {
    const responses = openApiDocument.paths["/api/media"]?.post?.responses;

    expect(responses).toHaveProperty("400");
    expect(responses).toHaveProperty("408");
    expect(responses).toHaveProperty("413");
    expect(openApiDocument.paths["/api/media"]?.post?.description).toContain(
      "2,800,000 encoded request bytes",
    );
  });

  it("documents request correlation on successful and failed API responses", () => {
    const responses =
      openApiDocument.paths["/api/public/settings"]?.get?.responses;
    const header = { schema: { type: "string", format: "uuid" } };
    expect(responses?.[200]).toMatchObject({
      headers: { "X-Request-Id": header },
    });
    expect(responses?.[500]).toMatchObject({
      headers: { "X-Request-Id": header },
    });
    expect(
      openApiDocument.paths["/api/health"]?.get?.responses?.[200],
    ).not.toHaveProperty("headers");
  });

  it("documents the allowlisted listing mode and bounded post batch size", () => {
    const properties = openApiDocument.components?.schemas?.SettingsUpdate;
    expect(properties).toMatchObject({
      properties: {
        postListingMode: { enum: ["PAGINATION", "LOAD_MORE"] },
        postsPerPage: { type: "integer", minimum: 1, maximum: 50 },
      },
    });
  });

  it("documents the sanitized provider status returned by Settings writes", () => {
    expect(
      openApiDocument.paths["/api/admin/settings"]?.put?.responses?.[200],
    ).toMatchObject({
      content: {
        "application/json": {
          schema: { $ref: "#/components/schemas/SettingsSaved" },
        },
      },
    });
    const schema = openApiDocument.components?.schemas?.SettingsSaved;
    expect(schema).toMatchObject({
      properties: {
        oauthProviders: {
          items: {
            required: [
              "provider",
              "hasClientId",
              "hasClientSecret",
              "operational",
            ],
          },
        },
      },
    });
    expect(JSON.stringify(schema)).not.toContain('"clientSecret"');
  });

  it("derives serialized content inputs while documenting the different editor projection", () => {
    const schemas = openApiDocument.components?.schemas;
    expect(schemas?.PageCreate).toMatchObject({
      properties: {
        type: { enum: ["PAGE"] },
        title: { maxLength: 300 },
        content: { type: "string", maxLength: 1000000 },
        tagIds: { type: "array", maxItems: 100 },
        categoryIds: { type: "array", maxItems: 100 },
      },
    });
    expect(schemas?.PageUpdate).toHaveProperty("required", ["expectedVersion"]);
    expect(schemas?.PageUpdate).toMatchObject({
      properties: { categoryIds: { type: "array", maxItems: 100 } },
    });
    expect(schemas?.PageDetail).toMatchObject({
      properties: { item: { properties: { content: { type: "array" } } } },
    });
  });
});
