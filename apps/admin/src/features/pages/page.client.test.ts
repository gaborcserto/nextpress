import { pageLayouts, readRichContent } from "@nextpress/shared/content";
import { describe, expect, it } from "vitest";

import { pageValuesToDto, pageWorkingPatch } from "./page.client";

import type { PageFormValues } from "@/features/content/editor/contracts";

const paragraph: PageFormValues["excerpt"] = [
  { type: "paragraph", children: [{ text: "Search text" }] },
];

function values(layout: string, excerpt?: PageFormValues["excerpt"]) {
  return {
    type: layout,
    status: "PUBLISHED",
    slug: "page",
    title: "Page",
    content: [{ type: "paragraph", children: [{ text: "" }] }],
    tags: [],
    parentId: null,
    inHeaderMenu: false,
    inFooterMenu: false,
    ...(excerpt === undefined ? {} : { excerpt }),
  } as unknown as PageFormValues;
}

describe("page save payload", () => {
  it("sends the Homepage search description with its record", () => {
    const dto = pageValuesToDto(values(pageLayouts.home, paragraph));

    expect(readRichContent(dto.excerpt ?? null).blocks[0]).toMatchObject({
      children: [{ text: "Search text" }],
    });
  });

  it("sends the Homepage search description in its working draft patch", () => {
    const patch = pageWorkingPatch(values(pageLayouts.home, paragraph));

    expect(patch.excerpt).toBe(
      pageValuesToDto(values(pageLayouts.home, paragraph)).excerpt,
    );
  });

  it("never sends a search description for ordinary pages", () => {
    const dto = pageValuesToDto(values(pageLayouts.standard));

    expect(dto).not.toHaveProperty("excerpt");
    expect(pageWorkingPatch(values(pageLayouts.standard))).not.toHaveProperty(
      "excerpt",
    );
  });
});
