import { RichDocumentSchema } from "@nextpress/shared/content";
import { describe, expect, it } from "vitest";

import { richDocumentHtml } from "./rich-html";

describe("richDocumentHtml embeds", () => {
  it("carries an embed as a link to its canonical address, never as provider markup", () => {
    const document = RichDocumentSchema.parse({
      version: 1,
      blocks: [
        {
          type: "embed",
          provider: "youtube",
          kind: "video",
          url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
          contentId: "dQw4w9WgXcQ",
          children: [{ text: "" }],
        },
      ],
    });

    const html = richDocumentHtml(document, new URL("https://example.com"));

    expect(html).toBe(
      '<p><a href="https://www.youtube.com/watch?v=dQw4w9WgXcQ" rel="noopener noreferrer">https://www.youtube.com/watch?v=dQw4w9WgXcQ</a></p>',
    );
    expect(html).not.toMatch(/<(iframe|script)/i);
  });
});
