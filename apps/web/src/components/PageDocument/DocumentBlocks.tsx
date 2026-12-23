import { ContentMediaImage } from "@/components/public-content/ContentMediaImage";

import styles from "./PageDocument.module.css";

import type { PageBlock } from "@nextpress/shared/page-document";

type BlockProps<Type extends PageBlock["type"]> = Extract<
  PageBlock,
  { type: Type }
>["props"];

export function HeroBlock({
  props,
  gif,
}: {
  props: BlockProps<"hero">;
  gif: boolean | undefined;
}) {
  return (
    <section className={styles.hero}>
      <h2>{props.title}</h2>
      <p>{props.description}</p>
      {props.mediaId && (
        <ContentMediaImage
          src={`/media/${props.mediaId}`}
          gif={gif}
          alt=""
          width={1200}
          height={800}
          sizes="(max-width: 48rem) 100vw, 768px"
          style={{ width: "100%", height: "auto" }}
        />
      )}
    </section>
  );
}

export function DocumentFileBlock({
  props,
  documentOrigin,
}: {
  props: BlockProps<"document">;
  documentOrigin: string | undefined;
}) {
  return (
    <div className={styles.download}>
      <a
        href={`${documentOrigin ?? ""}${documentOrigin ? "/api" : ""}/media/${props.documentId}`}
        target={documentOrigin ? "_blank" : undefined}
        rel={documentOrigin ? "noopener" : undefined}
      >
        {props.label || "PDF"} <small>(PDF)</small>
      </a>
      {props.description && <p>{props.description}</p>}
    </div>
  );
}

export function ImageBlock({
  props,
  gif,
}: {
  props: BlockProps<"image">;
  gif: boolean | undefined;
}) {
  return (
    <ContentMediaImage
      src={`/media/${props.mediaId}`}
      gif={gif}
      alt={props.alt}
      viewer
      width={1200}
      height={800}
      sizes="(max-width: 48rem) 100vw, 768px"
      style={{ width: "100%", height: "auto" }}
    />
  );
}
