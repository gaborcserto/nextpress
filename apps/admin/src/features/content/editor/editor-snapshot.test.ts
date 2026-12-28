import { describe, expect, it } from "vitest";

import { editorSnapshot } from "./editor-snapshot";

describe("editor change detection", () => {
  it("counts a category change as an unsaved change while the tags stay the same", () => {
    const cache = new WeakMap<object, string>();
    const saved = editorSnapshot(
      { title: "Story", tags: [{ id: "tag" }], categories: [{ id: "news" }] },
      false,
      cache,
    );
    const edited = editorSnapshot(
      {
        title: "Story",
        tags: [{ id: "tag" }],
        categories: [{ id: "analysis" }],
      },
      false,
      cache,
    );

    expect(edited).not.toBe(saved);
  });

  it("treats pages without categories the same as before categories existed", () => {
    const cache = new WeakMap<object, string>();
    const withoutField = editorSnapshot(
      { title: "Page", tags: [] },
      false,
      cache,
    );
    const withEmptyList = editorSnapshot(
      { title: "Page", tags: [], categories: undefined },
      false,
      cache,
    );

    expect(withEmptyList).toBe(withoutField);
  });
});
