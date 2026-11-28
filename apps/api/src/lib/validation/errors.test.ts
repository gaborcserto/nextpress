import { PageDocumentSchema } from "@nextpress/shared/page-document";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import { zodIssues } from "./errors";

describe("validation issue projection", () => {
  it("adds allowlisted identifiers without changing paths or messages", () => {
    const result = z.object({ email: z.email() }).safeParse({ email: "bad" });

    if (result.success) {
      throw new Error("Expected invalid email input");
    }

    expect(zodIssues(result.error)).toEqual([
      {
        path: "email",
        message: expect.any(String),
        code: "validation.invalidFormat",
      },
    ]);
  });

  it("keeps unknown Zod issue kinds free of public identifiers", () => {
    const result = z
      .object({ count: z.number().refine((count) => count > 0) })
      .safeParse({ count: -1 });

    if (result.success) {
      throw new Error("Expected invalid count input");
    }

    expect(zodIssues(result.error)?.[0]).toMatchObject({ path: "count" });
    expect(zodIssues(result.error)?.[0]).not.toHaveProperty("code");
  });

  it("returns null for errors outside Zod validation", () => {
    expect(zodIssues(new Error("internal detail"))).toBeNull();
  });

  it("maps an invalid enum value to an application identifier", () => {
    const result = z.enum(["draft", "published"]).safeParse("other");

    if (result.success) {
      throw new Error("Expected invalid enum value");
    }

    expect(zodIssues(result.error)?.[0]).toMatchObject({
      code: "validation.invalidValue",
    });
  });

  it("exposes only allowlisted custom refinement identifiers", () => {
    const schema = z.string().superRefine((_value, context) => {
      context.addIssue({
        code: "custom",
        message: "Duplicate",
        params: { publicCode: "validation.duplicateBlockId" },
      });
      context.addIssue({
        code: "custom",
        message: "Other",
        params: { publicCode: "internal.secret" },
      });
    });
    const result = schema.safeParse("x");

    if (result.success) {
      throw new Error("Expected invalid input");
    }

    expect(zodIssues(result.error)).toEqual([
      { path: null, message: "Duplicate", code: "validation.duplicateBlockId" },
      { path: null, message: "Other" },
    ]);
  });

  it("identifies duplicate block IDs from the page document schema", () => {
    const block = {
      id: "same",
      version: 1,
      type: "hero",
      props: { title: "Title", description: "" },
    };
    const result = PageDocumentSchema.safeParse({
      version: 1,
      blocks: [block, block],
    });

    if (result.success) {
      throw new Error("Expected duplicate block validation failure");
    }

    expect(zodIssues(result.error)).toContainEqual({
      path: null,
      message: "Block IDs must be unique",
      code: "validation.duplicateBlockId",
    });
  });
});
