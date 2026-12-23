import {
  type PageBlock,
  type PageDocument as Document,
} from "@nextpress/shared/page-document";

import { LocaleLink as Link } from "@/lib/i18n/client";

import { DocumentFileBlock, HeroBlock, ImageBlock } from "./DocumentBlocks";
import styles from "./PageDocument.module.css";
import { RichContent } from "../RichContent";

import type { ComponentType } from "react";

export type DocumentListingProps = Extract<
  PageBlock,
  { type: "content-listing" }
>["props"];
type ListingComponent = ComponentType<DocumentListingProps>;

export function DocumentListingItems({
  items,
}: {
  items: { type: "POST" | "PAGE"; slug: string; title: string }[];
}) {
  return (
    <ul>
      {items.map((item) => (
        <li key={`${item.type}:${item.slug}`}>
          <Link
            href={`/${item.type === "POST" ? "posts" : "pages"}/${item.slug}`}
          >
            {item.title}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function ColumnsBlock({
  block,
  Listing,
  gifMediaIds,
  documentOrigin,
}: {
  block: Extract<PageBlock, { type: "columns" }>;
  Listing: ListingComponent;
  gifMediaIds?: readonly string[];
  documentOrigin?: string;
}) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 15rem), 1fr))",
        gap: "1rem",
      }}
    >
      {block.regions.map((region, index) => (
        <section key={index}>
          {region.map((child) => (
            <Block
              key={child.id}
              block={child}
              Listing={Listing}
              gifMediaIds={gifMediaIds}
              documentOrigin={documentOrigin}
            />
          ))}
        </section>
      ))}
    </div>
  );
}

function Block({
  block,
  Listing,
  gifMediaIds,
  documentOrigin,
}: {
  block: PageBlock;
  Listing: ListingComponent;
  gifMediaIds?: readonly string[];
  documentOrigin?: string;
}) {
  switch (block.type) {
    case "rich-text":
      return <RichContent content={block.props.document} />;
    case "hero":
      return (
        <HeroBlock
          props={block.props}
          gif={gifMediaIds?.includes(block.props.mediaId ?? "")}
        />
      );
    case "document":
      return (
        <DocumentFileBlock
          props={block.props}
          documentOrigin={documentOrigin}
        />
      );
    case "image":
      return (
        <ImageBlock
          props={block.props}
          gif={gifMediaIds?.includes(block.props.mediaId)}
        />
      );
    case "call-to-action":
      return (
        <Link className={styles.action} href={block.props.href}>
          {block.props.label}
        </Link>
      );
    case "columns":
      return (
        <ColumnsBlock
          block={block}
          Listing={Listing}
          gifMediaIds={gifMediaIds}
          documentOrigin={documentOrigin}
        />
      );
    case "content-listing":
      return <Listing {...block.props} />;
  }
}

export function PageDocumentView({
  document,
  Listing,
  gifMediaIds,
  documentOrigin,
}: {
  document: Document;
  documentOrigin?: string;
  Listing: ListingComponent;
  gifMediaIds?: readonly string[];
}) {
  return (
    <div className={styles.document}>
      {document.blocks.map((block) => (
        <Block
          key={block.id}
          block={block}
          Listing={Listing}
          gifMediaIds={gifMediaIds}
          documentOrigin={documentOrigin}
        />
      ))}
    </div>
  );
}
