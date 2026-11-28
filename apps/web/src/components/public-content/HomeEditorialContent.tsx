import { RichContent } from "@/components/RichContent";
import { parsePublicRichContent } from "@/lib/content/rich-content";

import type { RichDocument } from "@nextpress/shared/content";

export function HomeEditorialContent({
  content,
  mediaOrigin,
}: {
  content: RichDocument | string | null;
  mediaOrigin?: string;
}) {
  const document = parsePublicRichContent(content);
  const hasContent = document.blocks.some((block) => {
    if (block.type === "image") {
      return true;
    }

    if (block.type === "bulleted-list" || block.type === "numbered-list") {
      return block.children.some((item) =>
        item.children.some((leaf) => leaf.text.trim().length > 0),
      );
    }

    return block.children.some((leaf) => leaf.text.trim().length > 0);
  });

  return hasContent ? (
    <RichContent content={document} mediaOrigin={mediaOrigin} />
  ) : null;
}
