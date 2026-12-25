import { createEditor, Editor, Transforms, type Descendant } from "slate";
import { withHistory } from "slate-history";
import { describe, expect, it } from "vitest";

import {
  embedElement,
  insertEmbed,
  removeEmbed,
  replaceEmbed,
  selectedEmbed,
  withVoidEmbeds,
} from "./slate.embed";

import type { EmbedReference } from "@nextpress/shared/embeds";

const youtube: EmbedReference = {
  provider: "youtube",
  kind: "video",
  url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
  contentId: "dQw4w9WgXcQ",
};

const vimeo: EmbedReference = {
  provider: "vimeo",
  kind: "video",
  url: "https://vimeo.com/76979871",
  contentId: "76979871",
};

function paragraph(text: string): Descendant {
  return { type: "paragraph", children: [{ text }] };
}

function createTestEditor(value: Descendant[]) {
  const editor = withVoidEmbeds(withHistory(createEditor()));
  editor.children = value;
  Transforms.select(editor, Editor.end(editor, []));

  return editor;
}

describe("Slate embed transforms", () => {
  it("makes stored embeds atomic so the caret is never placed inside their reference", () => {
    const editor = createTestEditor([
      paragraph("Before"),
      embedElement(youtube, undefined),
    ]);

    expect(editor.isVoid(embedElement(youtube, undefined))).toBe(true);
    expect(
      editor.isVoid({ type: "paragraph", children: [{ text: "Before" }] }),
    ).toBe(false);
  });

  it("inserts a validated reference after the paragraph that holds the caret", () => {
    const editor = createTestEditor([paragraph("Before")]);

    expect(insertEmbed(editor, null, embedElement(youtube, "center"))).toBe(
      true,
    );

    expect(editor.children).toEqual([
      paragraph("Before"),
      {
        type: "embed",
        provider: "youtube",
        kind: "video",
        url: youtube.url,
        contentId: youtube.contentId,
        align: "center",
        children: [{ text: "" }],
      },
    ]);
  });

  it("replaces an existing embed in place and keeps the surrounding content", () => {
    const editor = createTestEditor([
      paragraph("Before"),
      embedElement(youtube, undefined),
      paragraph("After"),
    ]);

    replaceEmbed(editor, [1], embedElement(vimeo, undefined));

    expect(editor.children).toHaveLength(3);
    expect(editor.children[0]).toEqual(paragraph("Before"));
    expect(editor.children[1]).toMatchObject({
      provider: "vimeo",
      url: vimeo.url,
    });
    expect(editor.children[2]).toEqual(paragraph("After"));
  });

  it("removes one embed and leaves the paragraphs around it", () => {
    const editor = createTestEditor([
      paragraph("Before"),
      embedElement(youtube, undefined),
      paragraph("After"),
    ]);

    removeEmbed(editor, [1]);

    expect(editor.children).toEqual([paragraph("Before"), paragraph("After")]);
  });

  it("finds the embed that holds the selection so the dialog opens in edit mode", () => {
    const editor = createTestEditor([
      paragraph("Before"),
      embedElement(youtube, undefined),
    ]);

    Transforms.select(editor, { path: [1, 0], offset: 0 });

    expect(selectedEmbed(editor)).toEqual({
      element: expect.objectContaining({ provider: "youtube" }),
      path: [1],
    });
  });

  it("returns no embed when the caret is in ordinary text", () => {
    const editor = createTestEditor([
      paragraph("Before"),
      embedElement(youtube, undefined),
    ]);

    Transforms.select(editor, { path: [0, 0], offset: 2 });

    expect(selectedEmbed(editor)).toBeNull();
  });

  it("stores alignment only when one was chosen", () => {
    expect(embedElement(youtube, undefined)).not.toHaveProperty("align");
    expect(embedElement(youtube, "right")).toHaveProperty("align", "right");
  });
});
