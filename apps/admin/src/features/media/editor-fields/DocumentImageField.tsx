import {
  PageDocumentSchema,
  type PageBlock,
  type PageDocument,
} from "@nextpress/shared/page-document";
import { useState, type ReactNode } from "react";
import { BsFileEarmarkPdf, BsImage } from "react-icons/bs";

import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminButton } from "@/ui/primitives";

import { DocumentPicker, MediaPicker } from "../MediaPicker/MediaPicker";

import type { MediaAsset } from "@nextpress/shared/media";

type AssetBlock = Extract<PageBlock, { type: "hero" | "image" | "document" }>;
type DocumentBlock = Extract<AssetBlock, { type: "document" }>;
type DocumentTarget = AssetBlock | "new-image" | "new-document";

/** Replaces the block with the given id, at the top level or inside a column; no replacement removes it. */
function replaceBlockIn(
  blocks: PageBlock[],
  id: string,
  replacement?: AssetBlock,
): PageBlock[] {
  return blocks.flatMap<PageBlock>((block) => {
    if (block.id === id) {
      return replacement ? [replacement] : [];
    }

    if (block.type === "columns") {
      return [
        {
          ...block,
          regions: block.regions.map((region) =>
            region.flatMap((child) =>
              child.id === id ? (replacement ? [replacement] : []) : [child],
            ),
          ),
        },
      ];
    }

    return [block];
  });
}

/** The page's blocks after the library choice: a new block is appended, a chosen one is re-pointed at the asset. */
function blocksAfterChoice(
  blocks: PageBlock[],
  target: DocumentTarget,
  asset: MediaAsset,
): PageBlock[] {
  if (
    target === "new-document" ||
    (typeof target !== "string" && target.type === "document")
  ) {
    const block: DocumentBlock = {
      id: target === "new-document" ? crypto.randomUUID() : target.id,
      type: "document",
      version: 1,
      props: {
        documentId: asset.id,
        label: asset.caption || asset.filename || "PDF",
        description: asset.description ?? "",
      },
    };

    if (target === "new-document") {
      return [...blocks, block];
    }

    return replaceBlockIn(blocks, target.id, {
      ...block,
      props: { ...target.props, documentId: asset.id },
    });
  }

  if (target === "new-image") {
    return [
      ...blocks,
      {
        id: crypto.randomUUID(),
        type: "image",
        version: 1,
        props: { mediaId: asset.id, alt: asset.alt ?? "" },
      },
    ];
  }

  if (target.type === "hero") {
    return replaceBlockIn(blocks, target.id, {
      ...target,
      props: { ...target.props, mediaId: asset.id },
    });
  }

  return replaceBlockIn(blocks, target.id, {
    ...target,
    props: { mediaId: asset.id, alt: asset.alt ?? "" },
  });
}

/** The image, hero and document blocks of the page, including those inside columns. */
function assetBlocksOf(blocks: PageBlock[]): AssetBlock[] {
  return blocks
    .flatMap((block) =>
      block.type === "columns" ? block.regions.flat() : [block],
    )
    .filter(
      (block): block is AssetBlock =>
        block.type === "image" ||
        block.type === "hero" ||
        block.type === "document",
    );
}

/** Removing a hero keeps its title and description; other asset blocks are removed. */
function blocksAfterRemove(
  blocks: PageBlock[],
  block: AssetBlock,
): PageBlock[] {
  if (block.type === "hero") {
    return replaceBlockIn(blocks, block.id, {
      ...block,
      props: {
        title: block.props.title,
        description: block.props.description,
      },
    });
  }

  return replaceBlockIn(blocks, block.id);
}

/** The page's asset blocks, the picker target, and the validated write-back of the document. */
function useAssetBlocks(
  value: PageDocument | null | undefined,
  onChange: (value: PageDocument) => void,
) {
  const [target, setTarget] = useState<DocumentTarget | null>(null);
  const [error, setError] = useState(false);
  const blocks = value?.blocks ?? [];

  function update(next: PageBlock[]) {
    const result = PageDocumentSchema.safeParse({ version: 1, blocks: next });
    setError(!result.success);

    if (result.success) {
      onChange(result.data);
    }
  }

  function choose([asset]: MediaAsset[]) {
    if (!asset || !target) {
      return;
    }

    update(blocksAfterChoice(blocks, target, asset));
    setTarget(null);
  }

  function changeBlock(block: AssetBlock, replacement: AssetBlock) {
    update(replaceBlockIn(blocks, block.id, replacement));
  }

  function removeBlock(block: AssetBlock) {
    update(blocksAfterRemove(blocks, block));
  }

  return {
    blocks,
    assets: assetBlocksOf(blocks),
    target,
    setTarget,
    error,
    choose,
    changeBlock,
    removeBlock,
  };
}

export function DocumentImageField({
  value,
  onChange,
  disabled,
  renderEditor,
}: {
  value?: PageDocument | null;
  onChange: (value: PageDocument) => void;
  disabled?: boolean;
  renderEditor?: (actions: ReactNode) => ReactNode;
}) {
  const text = useTranslations("media");
  const blocks = useAssetBlocks(value, onChange);
  const actions = (
    <AddAssetActions
      disabled={disabled || blocks.blocks.length >= 100}
      onImage={() => blocks.setTarget("new-image")}
      onDocument={() => blocks.setTarget("new-document")}
    />
  );

  return (
    <>
      {renderEditor?.(actions)}
      {(blocks.assets.length > 0 || !renderEditor) && (
        <fieldset className="mt-4 min-w-0 space-y-2">
          <legend className="font-semibold">{text("contentAssets")}</legend>
          <AssetBlockList
            assets={blocks.assets}
            disabled={disabled}
            onChange={blocks.changeBlock}
            onChoose={blocks.setTarget}
            onRemove={blocks.removeBlock}
          />
          {!renderEditor && actions}
        </fieldset>
      )}
      {blocks.error && <p role="alert">{text("documentLimit")}</p>}
      {blocks.target && (
        <AssetPicker
          target={blocks.target}
          onCancel={() => blocks.setTarget(null)}
          onConfirm={blocks.choose}
        />
      )}
    </>
  );
}

/** The library picker for the target: documents use the document picker, images the media picker. */
function AssetPicker({
  target,
  onCancel,
  onConfirm,
}: {
  target: DocumentTarget;
  onCancel: () => void;
  onConfirm: (assets: MediaAsset[]) => void;
}) {
  const documentTarget =
    target === "new-document" ||
    (typeof target !== "string" && target.type === "document");

  return documentTarget ? (
    <DocumentPicker onCancel={onCancel} onConfirm={onConfirm} />
  ) : (
    <MediaPicker onCancel={onCancel} onConfirm={onConfirm} />
  );
}

function AssetBlockList({
  assets,
  disabled,
  onChange,
  onChoose,
  onRemove,
}: {
  assets: AssetBlock[];
  disabled?: boolean;
  onChange: (block: AssetBlock, replacement: AssetBlock) => void;
  onChoose: (target: AssetBlock) => void;
  onRemove: (block: AssetBlock) => void;
}) {
  if (assets.length === 0) {
    return null;
  }

  return (
    <ul className="grid gap-2">
      {assets.map((block) => (
        <AssetBlockRow
          key={block.id}
          block={block}
          disabled={disabled}
          onChange={(replacement) => onChange(block, replacement)}
          onChoose={() => onChoose(block)}
          onRemove={() => onRemove(block)}
        />
      ))}
    </ul>
  );
}

function AddAssetActions({
  disabled,
  onImage,
  onDocument,
}: {
  disabled: boolean;
  onImage: () => void;
  onDocument: () => void;
}) {
  const text = useTranslations("media");

  return (
    <div className="flex gap-1">
      <AdminButton
        type="button"
        size="sm"
        variant="ghost"
        title={text("addContentImage")}
        aria-label={text("addContentImage")}
        disabled={disabled}
        onMouseDown={(event) => event.preventDefault()}
        onClick={onImage}
      >
        <BsImage aria-hidden />
      </AdminButton>
      <AdminButton
        type="button"
        size="sm"
        variant="ghost"
        title={text("addContentDocument")}
        aria-label={text("addContentDocument")}
        disabled={disabled}
        onMouseDown={(event) => event.preventDefault()}
        onClick={onDocument}
      >
        <BsFileEarmarkPdf aria-hidden />
      </AdminButton>
    </div>
  );
}

/** One image, hero or document block: its fields, and the controls to choose a new asset or remove it. */
function AssetBlockRow({
  block,
  disabled,
  onChange,
  onChoose,
  onRemove,
}: {
  block: AssetBlock;
  disabled?: boolean;
  onChange: (replacement: AssetBlock) => void;
  onChoose: () => void;
  onRemove: () => void;
}) {
  return (
    <li className="grid gap-2">
      <span className="wrap-anywhere">
        {block.type === "hero"
          ? block.props.title
          : block.type === "document"
            ? "PDF"
            : block.props.mediaId}
      </span>
      {block.type === "image" && (
        <ImageBlockFields
          block={block}
          disabled={disabled}
          onChange={onChange}
        />
      )}
      {block.type === "document" && (
        <DocumentBlockFields
          block={block}
          disabled={disabled}
          onChange={onChange}
        />
      )}
      <AssetBlockActions
        block={block}
        disabled={disabled}
        onChoose={onChoose}
        onRemove={onRemove}
      />
    </li>
  );
}

/** The choose and remove actions of an asset block; a block without an asset has nothing to remove. */
function AssetBlockActions({
  block,
  disabled,
  onChoose,
  onRemove,
}: {
  block: AssetBlock;
  disabled?: boolean;
  onChoose: () => void;
  onRemove: () => void;
}) {
  const text = useTranslations("media");
  const documents = useTranslations("documents");

  return (
    <div className="flex flex-wrap gap-2">
      <AdminButton
        type="button"
        size="sm"
        variant="outline"
        disabled={disabled}
        onClick={onChoose}
      >
        {block.type === "document" ? documents("choose") : text("choose")}
      </AdminButton>
      {(block.type === "document" || block.props.mediaId) && (
        <AdminButton
          type="button"
          size="sm"
          variant="ghost"
          disabled={disabled}
          onClick={onRemove}
        >
          {text("remove")}
        </AdminButton>
      )}
    </div>
  );
}

function ImageBlockFields({
  block,
  disabled,
  onChange,
}: {
  block: Extract<AssetBlock, { type: "image" }>;
  disabled?: boolean;
  onChange: (replacement: AssetBlock) => void;
}) {
  const text = useTranslations("media");

  return (
    <label className="grid gap-1">
      {text("alt")}
      <input
        className="input w-full"
        value={block.props.alt}
        maxLength={500}
        disabled={disabled}
        onChange={(event) =>
          onChange({
            ...block,
            props: { ...block.props, alt: event.currentTarget.value },
          })
        }
      />
    </label>
  );
}

function DocumentBlockFields({
  block,
  disabled,
  onChange,
}: {
  block: DocumentBlock;
  disabled?: boolean;
  onChange: (replacement: AssetBlock) => void;
}) {
  const text = useTranslations("media");
  const documents = useTranslations("documents");

  return (
    <>
      <label className="grid gap-1">
        {documents("caption")}
        <input
          className="input w-full"
          value={block.props.label}
          maxLength={500}
          disabled={disabled}
          onChange={(event) =>
            onChange({
              ...block,
              props: { ...block.props, label: event.currentTarget.value },
            })
          }
        />
      </label>
      <label className="grid gap-1">
        {text("description")}
        <textarea
          className="textarea w-full"
          value={block.props.description}
          maxLength={2000}
          disabled={disabled}
          onChange={(event) =>
            onChange({
              ...block,
              props: { ...block.props, description: event.currentTarget.value },
            })
          }
        />
      </label>
    </>
  );
}
