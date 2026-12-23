import { useId, type ReactNode, type RefObject } from "react";

import { useTextOverflow } from "@/ui/components/TruncatedText/useTextOverflow";
import { Tooltip } from "@/ui/primitives/Tooltip/Tooltip";

/** A file tile or row: the full name shows in a tooltip when either line is truncated. */
export function MediaAssetButton({
  className,
  pressed,
  onClick,
  label,
  filename,
  list,
  thumbnail,
  children,
}: {
  className: string;
  pressed?: boolean;
  onClick: () => void;
  label: string;
  filename?: string;
  list: boolean;
  thumbnail: ReactNode;
  children: ReactNode;
}) {
  const title = useTextOverflow(label);
  const name = useTextOverflow(filename ?? "");

  return (
    <AssetTooltip
      enabled={title.truncated || name.truncated}
      label={label}
      filename={filename}
    >
      <button
        type="button"
        className={className}
        aria-pressed={pressed}
        onClick={onClick}
      >
        <AssetFace
          list={list}
          thumbnail={thumbnail}
          label={label}
          filename={filename}
          titleRef={title.ref}
          filenameRef={name.ref}
        >
          {children}
        </AssetFace>
      </button>
    </AssetTooltip>
  );
}

/** Shows the full title and file name on hover or touch when either is cut short. */
function AssetTooltip({
  enabled,
  label,
  filename,
  children,
}: {
  enabled: boolean;
  label: string;
  filename: string | undefined;
  children: ReactNode;
}) {
  const id = useId();

  return (
    <Tooltip
      id={id}
      enabled={enabled}
      touchPreview
      content={tooltipContent(label, filename)}
    >
      {children}
    </Tooltip>
  );
}

/** The visible content of a file tile or row: thumbnail, name, and any details. */
function AssetFace({
  list,
  thumbnail,
  label,
  filename,
  titleRef,
  filenameRef,
  children,
}: {
  list: boolean;
  thumbnail: ReactNode;
  label: string;
  filename?: string;
  titleRef: RefObject<HTMLElement | null>;
  filenameRef: RefObject<HTMLElement | null>;
  children: ReactNode;
}) {
  return (
    <span
      className={
        list
          ? "grid grid-cols-[3rem_minmax(0,1fr)] items-center gap-3"
          : "grid grid-cols-[minmax(0,1fr)] gap-2"
      }
    >
      {thumbnail}
      <span className="min-w-0 wrap-anywhere">
        <span ref={titleRef} className="admin-ellipsis">
          {label}
        </span>
        {filename && (
          <small ref={filenameRef} className="admin-ellipsis">
            {filename}
          </small>
        )}
        {children}
      </span>
    </span>
  );
}

/** The tooltip repeats the title and the file name, one per line, when a file has both. */
function tooltipContent(label: string, filename: string | undefined) {
  if (!filename) {
    return label;
  }

  return (
    <>
      {label}
      <br />
      {filename}
    </>
  );
}
