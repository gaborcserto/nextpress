import { canonicalUrl } from "./urls";
import { xmlText } from "./xml";

import type { RichDocument } from "@nextpress/shared/content";

type RichBlock = RichDocument["blocks"][number];
type RichText = Extract<RichBlock, { type: "paragraph" }>["children"][number];

/**
 * Serializes a published rich document to the small HTML subset that feeds carry. Only the
 * fixed element set below is emitted, text is escaped, and links are restricted to HTTPS and
 * site-relative paths, so the result is safe for any feed reader that renders HTML.
 */
export function richDocumentHtml(document: RichDocument, origin: URL): string {
  return document.blocks.map((block) => blockHtml(block, origin)).join("");
}

function blockHtml(block: RichBlock, origin: URL): string {
  switch (block.type) {
    case "paragraph":
      return `<p>${inlineHtml(block.children, origin)}</p>`;
    case "heading":
      return `<h${block.level}>${inlineHtml(block.children, origin)}</h${block.level}>`;
    case "blockquote":
      return `<blockquote>${inlineHtml(block.children, origin)}</blockquote>`;
    case "code-block":
      return `<pre><code>${inlineHtml(block.children, origin)}</code></pre>`;
    case "bulleted-list":
      return `<ul>${listItemsHtml(block.children, origin)}</ul>`;
    case "numbered-list":
      return `<ol>${listItemsHtml(block.children, origin)}</ol>`;
    case "list-item":
      return `<ul>${listItemsHtml([block], origin)}</ul>`;
    case "image":
      return imageHtml(block, origin);
    case "embed":
      return embedHtml(block);
  }
}

/** Feeds never carry provider markup; an embed is its canonical HTTPS address as a link. */
function embedHtml(block: Extract<RichBlock, { type: "embed" }>): string {
  const href = xmlText(block.url);

  return `<p><a href="${href}" rel="noopener noreferrer">${href}</a></p>`;
}

function listItemsHtml(
  items: ReadonlyArray<{ children: RichText[] }>,
  origin: URL,
): string {
  return items
    .map((item) => `<li>${inlineHtml(item.children, origin)}</li>`)
    .join("");
}

function imageHtml(
  block: Extract<RichBlock, { type: "image" }>,
  origin: URL,
): string {
  const src = new URL(`/media/${encodeURIComponent(block.mediaId)}`, origin)
    .href;
  const dimensions = [
    block.width ? ` width="${block.width}"` : "",
    block.height ? ` height="${block.height}"` : "",
  ].join("");

  return `<figure><img src="${xmlText(src)}" alt="${xmlText(block.alt)}"${dimensions} loading="lazy"></figure>`;
}

function inlineHtml(children: readonly RichText[], origin: URL): string {
  return children.map((leaf) => leafHtml(leaf, origin)).join("");
}

function leafHtml(leaf: RichText, origin: URL): string {
  let html = xmlText(leaf.text);

  if (leaf.code) {
    html = `<code>${html}</code>`;
  }

  if (leaf.bold) {
    html = `<strong>${html}</strong>`;
  }

  if (leaf.italic) {
    html = `<em>${html}</em>`;
  }

  if (leaf.underline) {
    html = `<u>${html}</u>`;
  }

  if (leaf.strikethrough) {
    html = `<s>${html}</s>`;
  }

  const href = leaf.href ? feedHref(leaf.href, origin) : null;

  return href ? `<a href="${xmlText(href)}">${html}</a>` : html;
}

function feedHref(href: string, origin: URL): string | null {
  if (/^\/(?!\/)/.test(href)) {
    return canonicalUrl(origin, href);
  }

  try {
    const url = new URL(href);

    return url.protocol === "https:" && !url.username && !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}
