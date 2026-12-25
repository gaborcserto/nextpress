import { embedProviderName } from "@nextpress/shared/embeds";
import Image from "next/image";
import { createElement, type CSSProperties } from "react";

import { useTranslations } from "@/lib/i18n/use-translations";

import type { RenderElementProps, RenderLeafProps } from "slate-react";

/** An embedded image; it sits outside the text flow, so the editor does not edit its markup. */
function ImageBlock({
  attributes,
  element,
  children,
}: {
  attributes: RenderElementProps["attributes"];
  element: Extract<RenderElementProps["element"], { type: "image" }>;
  children: RenderElementProps["children"];
}) {
  return (
    <div {...attributes} contentEditable={false} className="my-4">
      <Image
        src={`/media/${element.mediaId}`}
        alt={element.alt}
        width={element.width ?? 800}
        height={element.height ?? 600}
        unoptimized
        sizes="100vw"
        className="max-h-160 max-w-full rounded-(--radius-control) object-contain"
      />
      {children}
    </div>
  );
}

/** A stored embed in the editor: its provider and address, without loading the provider. */
function EmbedCard({
  attributes,
  element,
  children,
}: {
  attributes: RenderElementProps["attributes"];
  element: Extract<RenderElementProps["element"], { type: "embed" }>;
  children: RenderElementProps["children"];
}) {
  const translate = useTranslations("embed");
  const provider = embedProviderName(element.provider);
  const kind = translate(`kind.${element.kind}`);

  return (
    <div
      {...attributes}
      contentEditable={false}
      className="my-4 rounded-(--radius-control) bg-(--surface-subtle) p-3"
    >
      <p className="font-semibold">
        {translate("blockLabel", { provider, kind })}
      </p>
      <p className="break-all text-(--text-muted)">{element.url}</p>
      {children}
    </div>
  );
}

/** Levels 2 to 5 keep their heading level; anything else renders as the smallest heading. */
function headingTag(level: number) {
  return level >= 2 && level <= 5 ? `h${level}` : "h6";
}

/** Text structure: headings, quotes, lists and code. Returns null for every other block. */
function structuralBlock(props: RenderElementProps) {
  const { attributes, children, element } = props;
  const style: CSSProperties = {
    textAlign: "align" in element ? element.align : undefined,
  };

  switch (element.type) {
    case "heading":
      return createElement(
        headingTag(element.level),
        { ...attributes, style },
        children,
      );
    case "blockquote":
      return (
        <blockquote
          {...attributes}
          style={style}
          className="border-s-4 border-(--surface-border) ps-4 italic"
        >
          {children}
        </blockquote>
      );
    case "bulleted-list":
      return (
        <ul {...attributes} style={style} className="list-disc ps-6">
          {children}
        </ul>
      );
    case "numbered-list":
      return (
        <ol {...attributes} style={style} className="list-decimal ps-6">
          {children}
        </ol>
      );
    case "list-item":
      return (
        <li {...attributes} style={style}>
          {children}
        </li>
      );
    case "code-block":
      return (
        <pre
          {...attributes}
          style={style}
          className="rounded-md border border-(--surface-border) bg-(--surface-subtle) p-3 overflow-auto"
        >
          <code>{children}</code>
        </pre>
      );
    default:
      return null;
  }
}

/** Images render through their own component; other blocks are text structure or plain paragraphs. */
function renderBlock(props: RenderElementProps) {
  const { attributes, children, element } = props;

  if (element.type === "embed") {
    return (
      <EmbedCard attributes={attributes} element={element}>
        {children}
      </EmbedCard>
    );
  }

  if (element.type === "image") {
    return (
      <ImageBlock attributes={attributes} element={element}>
        {children}
      </ImageBlock>
    );
  }

  return (
    structuralBlock(props) ?? (
      <p
        {...attributes}
        style={{ textAlign: "align" in element ? element.align : undefined }}
      >
        {children}
      </p>
    )
  );
}

/** Renders a block element; the module-level function keeps a stable identity for the editor. */
export function renderSlateElement(props: RenderElementProps) {
  return renderBlock(props);
}

/** Wraps a text leaf in its marks, innermost first, and links it when it carries an href. */
export function renderSlateLeaf(props: RenderLeafProps) {
  const { attributes, children, leaf } = props;

  let out = children;

  if (leaf.bold) {
    out = <strong>{out}</strong>;
  }

  if (leaf.italic) {
    out = <em>{out}</em>;
  }

  if (leaf.underline) {
    out = <u>{out}</u>;
  }

  if (leaf.strikethrough) {
    out = <s>{out}</s>;
  }

  if (leaf.code) {
    out = (
      <code className="px-1 rounded bg-(--surface-subtle) border border-(--surface-border)">
        {out}
      </code>
    );
  }

  if (leaf.href) {
    return (
      <a
        {...attributes}
        href={leaf.href}
        className="underline text-(--accent-text)"
      >
        {out}
      </a>
    );
  }

  return <span {...attributes}>{out}</span>;
}
