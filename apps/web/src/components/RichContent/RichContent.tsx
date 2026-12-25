import { Fragment, type ReactNode } from "react";

import { ContentMediaImage } from "@/components/public-content/ContentMediaImage";
import { parsePublicRichContent } from "@/lib/content/rich-content";

import { EmbedBlock } from "./EmbedBlock";
import styles from "./RichContent.module.css";

import type {
  RichBlock,
  RichDocument,
  RichText,
} from "@nextpress/shared/content";

const headings = { 2: "h2", 3: "h3", 4: "h4", 5: "h5", 6: "h6" } as const;

function renderText(leaf: RichText, mediaOrigin?: string): ReactNode {
  let text: ReactNode = leaf.text;

  if (leaf.code) {
    text = <code>{text}</code>;
  }

  if (leaf.bold) {
    text = <strong>{text}</strong>;
  }

  if (leaf.italic) {
    text = <em>{text}</em>;
  }

  if (leaf.underline) {
    text = <u>{text}</u>;
  }

  if (leaf.strikethrough) {
    text = <s>{text}</s>;
  }

  if (!leaf.href) {
    return text;
  }

  const isMediaLink = leaf.href.startsWith("/media/");
  const href =
    mediaOrigin && isMediaLink ? `${mediaOrigin}/api${leaf.href}` : leaf.href;

  return (
    <a
      href={href}
      target={mediaOrigin && isMediaLink ? "_blank" : undefined}
      rel={mediaOrigin && isMediaLink ? "noopener" : undefined}
    >
      {text}
    </a>
  );
}

function renderLeaves(leaves: RichText[], mediaOrigin?: string): ReactNode {
  return leaves.map((leaf, index) => (
    <Fragment key={index}>{renderText(leaf, mediaOrigin)}</Fragment>
  ));
}

function renderList(
  block: Extract<RichBlock, { type: "bulleted-list" | "numbered-list" }>,
  mediaOrigin?: string,
): ReactNode {
  const items = block.children.map((item, index) => (
    <li key={index} data-align={item.align}>
      {renderLeaves(item.children, mediaOrigin)}
    </li>
  ));

  return block.type === "bulleted-list" ? (
    <ul data-align={block.align}>{items}</ul>
  ) : (
    <ol data-align={block.align}>{items}</ol>
  );
}

function renderBlock(
  block: RichBlock,
  mediaOrigin?: string,
  headingId?: string,
): ReactNode {
  if (block.type === "image") {
    return (
      <ContentMediaImage
        src={`/media/${encodeURIComponent(block.mediaId)}`}
        alt={block.alt}
        width={block.width ?? 800}
        height={block.height ?? 600}
        loading="lazy"
        sizes="(max-width: 48rem) 100vw, 42rem"
        viewer
      />
    );
  }

  if (block.type === "embed") {
    return <EmbedBlock embed={block} align={block.align} />;
  }

  if (block.type === "bulleted-list" || block.type === "numbered-list") {
    return renderList(block, mediaOrigin);
  }

  const text = renderLeaves(block.children, mediaOrigin);

  switch (block.type) {
    case "paragraph":
      return <p data-align={block.align}>{text}</p>;
    case "heading": {
      // The canonical schema permits only h2 through h6; the page owns h1.
      const Heading = headings[block.level];

      return (
        <Heading id={headingId} data-align={block.align}>
          {text}
        </Heading>
      );
    }
    case "blockquote":
      return (
        <blockquote data-align={block.align}>
          <p>{text}</p>
        </blockquote>
      );
    case "code-block":
      return (
        <pre tabIndex={0} data-align={block.align}>
          <code>{block.children.map((leaf) => leaf.text).join("")}</code>
        </pre>
      );
    case "list-item":
      // Legacy/editor documents can contain a top-level list item.
      return (
        <ul>
          <li data-align={block.align}>{text}</li>
        </ul>
      );
  }
}

export function RichContent({
  content,
  className,
  mediaOrigin,
  headingIds,
}: {
  content: RichDocument | string | null;
  className?: string;
  mediaOrigin?: string;
  /** Anchor ids keyed by block index; the article table of contents links to them. */
  headingIds?: ReadonlyMap<number, string>;
}) {
  const document = parsePublicRichContent(content);

  return (
    <div className={[styles.prose, className].filter(Boolean).join(" ")}>
      {document.blocks.map((block, index) => (
        <Fragment key={index}>
          {renderBlock(block, mediaOrigin, headingIds?.get(index))}
        </Fragment>
      ))}
    </div>
  );
}
