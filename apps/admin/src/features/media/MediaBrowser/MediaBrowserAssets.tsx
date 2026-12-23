import {
  documentMime,
  type MediaAsset,
  type MediaBrowse,
} from "@nextpress/shared/media";
import { type HTMLAttributes, type ReactNode } from "react";
import { FaCloudUploadAlt, FaFilePdf, FaFolder } from "react-icons/fa";

import { useFormatter, useTranslations } from "@/lib/i18n/use-translations";
import { AdminTimestamp } from "@/lib/settings/admin-date-time";
import { AdminButton } from "@/ui/primitives";

import { MediaAssetButton } from "./MediaAssetButton";
import styles from "./MediaBrowser.module.css";
import { MediaThumbnail } from "../MediaThumbnail";
import { type MediaBrowserData } from "./use-media-browser-data";

type AssetCollection = NonNullable<MediaBrowserData["data"]>;

/** What the grid shows and how a file is marked as chosen or active. */
export type AssetGridProps = {
  view: "grid" | "list";
  library: boolean;
  selectMode: boolean;
  selectedIds: readonly string[];
  activeAssetId?: string;
  selected?: readonly string[];
  onUploadTile?: () => void;
  onAsset: (asset: MediaAsset) => void;
  onToggleAsset: (id: string) => void;
};

/** The file area: status and empty states, the grid or list, and the drop target around them. */
export function MediaBrowserAssets({
  browser,
  query,
  onQuery,
  documents,
  grid,
  dropAreaProps,
  dropOverlay,
}: {
  browser: MediaBrowserData;
  query: MediaBrowse;
  onQuery: (query: MediaBrowse) => void;
  documents: boolean;
  grid: AssetGridProps;
  dropAreaProps?: HTMLAttributes<HTMLDivElement>;
  dropOverlay?: ReactNode;
}) {
  const { data, error, isLoading, mutate } = browser;

  return (
    <>
      <div className={styles.dropArea} {...dropAreaProps}>
        {dropOverlay}
        {error && (
          <LoadError documents={documents} onRetry={() => void mutate()} />
        )}
        {isLoading && <AssetLoading documents={documents} />}
        {!isLoading && !error && data && data.items.length === 0 && (
          <EmptyAssets
            hasFilters={browser.hasFilters}
            folderId={query.folderId}
            onUploadTile={grid.onUploadTile}
            selectMode={grid.selectMode}
          />
        )}
        {data && data.items.length > 0 && (
          <AssetGrid data={data} query={query} grid={grid} />
        )}
      </div>
      {(query.page > 1 || data?.hasMore) && (
        <AssetPager
          query={query}
          onQuery={onQuery}
          hasMore={Boolean(data?.hasMore)}
        />
      )}
    </>
  );
}

function LoadError({
  documents,
  onRetry,
}: {
  documents: boolean;
  onRetry: () => void;
}) {
  const text = useTranslations("media");
  const documentText = useTranslations("documents");

  return (
    <div className="flex flex-wrap items-center gap-2">
      <p role="alert">
        {documents ? documentText("loadError") : text("loadError")}
      </p>
      <AdminButton type="button" variant="outline" onClick={onRetry}>
        {text("retry")}
      </AdminButton>
    </div>
  );
}

function AssetLoading({ documents }: { documents: boolean }) {
  const text = useTranslations("media");
  const documentText = useTranslations("documents");

  return (
    <p role="status">{documents ? documentText("loading") : text("loading")}</p>
  );
}

function EmptyAssets({
  hasFilters,
  folderId,
  onUploadTile,
  selectMode,
}: {
  hasFilters: boolean;
  folderId: string | null | undefined;
  onUploadTile?: () => void;
  selectMode: boolean;
}) {
  const text = useTranslations("media");

  return (
    <div
      className="grid justify-items-center gap-2 py-10 text-center"
      role="status"
    >
      {hasFilters ? (
        <>
          <h2 className="font-semibold">{text("noMatches")}</h2>
          <p className="max-w-prose text-sm text-(--text-muted)">
            {text("noMatchesDescription")}
          </p>
        </>
      ) : (
        <>
          <FaFolder aria-hidden className="size-10 text-(--text-muted)" />
          <h2 className="font-semibold">
            {folderId ? text("emptyFolderHeading") : text("emptyHeading")}
          </h2>
          <p className="max-w-prose text-sm text-(--text-muted)">
            {folderId
              ? text("emptyFolderDescription")
              : text("emptyDescription")}
          </p>
          {onUploadTile && !selectMode && (
            <AdminButton type="button" onClick={onUploadTile}>
              {text("uploadFiles")}
            </AdminButton>
          )}
        </>
      )}
    </div>
  );
}

/** Whether a file is marked: selected in the library's select mode, open in its panel, or chosen by a picker. */
function isAssetActive(
  asset: MediaAsset,
  grid: AssetGridProps,
): boolean | undefined {
  if (!grid.library) {
    return grid.selected?.includes(asset.id);
  }

  return grid.selectMode
    ? grid.selectedIds.includes(asset.id)
    : asset.id === grid.activeAssetId;
}

function AssetGrid({
  data,
  query,
  grid,
}: {
  data: AssetCollection;
  query: MediaBrowse;
  grid: AssetGridProps;
}) {
  return (
    <ul className={grid.view === "grid" ? styles.assetGrid : "grid gap-1"}>
      {grid.onUploadTile &&
        grid.view === "grid" &&
        !query.q &&
        !grid.selectMode && <UploadTile onUploadTile={grid.onUploadTile} />}
      {data.items.map((asset) => (
        <AssetCard
          key={asset.id}
          asset={asset}
          view={grid.view}
          library={grid.library}
          active={isAssetActive(asset, grid)}
          onClick={() => {
            if (grid.library && grid.selectMode) {
              grid.onToggleAsset(asset.id);
            } else {
              grid.onAsset(asset);
            }
          }}
        />
      ))}
    </ul>
  );
}

function UploadTile({ onUploadTile }: { onUploadTile: () => void }) {
  const text = useTranslations("media");

  return (
    <li className={styles.assetCell}>
      <button
        type="button"
        className={styles.uploadTile}
        onClick={onUploadTile}
      >
        <FaCloudUploadAlt aria-hidden="true" size={22} />
        <span>{text("dropTileTitle")}</span>
        <small>{text("dropTileHint")}</small>
      </button>
    </li>
  );
}

/** One file in the grid or list. */
function AssetCard({
  asset,
  view,
  library,
  active,
  onClick,
}: {
  asset: MediaAsset;
  view: "grid" | "list";
  library: boolean;
  active: boolean | undefined;
  onClick: () => void;
}) {
  const text = useTranslations("media");
  const name = asset.filename ?? asset.id;
  const isDocument = asset.mime === documentMime;

  return (
    <li className={view === "grid" ? styles.assetCell : "min-w-0"}>
      <MediaAssetButton
        pressed={active}
        onClick={onClick}
        label={asset.title || (isDocument ? asset.caption : null) || name}
        filename={
          asset.title || (isDocument && asset.caption) ? name : undefined
        }
        list={view === "list"}
        thumbnail={
          isDocument ? (
            <FaFilePdf aria-hidden="true" />
          ) : (
            <MediaThumbnail asset={{ ...asset, alt: "" }} />
          )
        }
        className={`${view === "grid" ? styles.assetTile : "w-full rounded-lg border p-2 text-start hover:bg-(--surface-subtle) focus-visible:outline-2 focus-visible:outline-(--focus-color)"} ${active ? "border-(--accent-solid) bg-(--surface-subtle)" : "border-(--surface-border)"}`}
      >
        {view === "list" && <ListAssetDetails asset={asset} />}
        {isDocument && <DocumentDates asset={asset} />}
        {library && !isDocument && !asset.alt && (
          <small className={styles.missingAlt}>{text("missingAltText")}</small>
        )}
        {active && !library && (
          <small className="block font-semibold">{text("selected")}</small>
        )}
      </MediaAssetButton>
    </li>
  );
}

/** Type, size, dimensions and creation date of a file in the list view. */
function ListAssetDetails({ asset }: { asset: MediaAsset }) {
  const text = useTranslations("media");
  const { number } = useFormatter();
  const isDocument = asset.mime === documentMime;

  return (
    <small className="block text-(--text-muted)">
      {asset.originalMime ?? asset.mime} ·{" "}
      {asset.size === null
        ? text("unknown")
        : `${number(Math.ceil(asset.size / 1024))} KiB`}
      {asset.width && asset.height && (
        <>
          {" "}
          · {asset.width} × {asset.height} px
        </>
      )}
      {!isDocument && (
        <>
          {" "}
          · {text("createdAt")} <AdminTimestamp value={asset.createdAt} />
        </>
      )}
    </small>
  );
}

function DocumentDates({ asset }: { asset: MediaAsset }) {
  const text = useTranslations("media");

  return (
    <small className="block text-(--text-muted)">
      {text("createdAt")} <AdminTimestamp value={asset.createdAt} />
      {asset.updatedAt && (
        <>
          {" "}
          · {text("updatedAt")} <AdminTimestamp value={asset.updatedAt} />
        </>
      )}
    </small>
  );
}

function AssetPager({
  query,
  onQuery,
  hasMore,
}: {
  query: MediaBrowse;
  onQuery: (query: MediaBrowse) => void;
  hasMore: boolean;
}) {
  const text = useTranslations("media");

  return (
    <div className="flex flex-wrap items-center gap-2">
      <AdminButton
        type="button"
        variant="outline"
        disabled={query.page <= 1}
        onClick={() => onQuery({ ...query, page: query.page - 1 })}
      >
        {text("previous")}
      </AdminButton>
      <span>
        {text("page")} {query.page}
      </span>
      <AdminButton
        type="button"
        variant="outline"
        disabled={!hasMore}
        onClick={() => onQuery({ ...query, page: query.page + 1 })}
      >
        {text("next")}
      </AdminButton>
    </div>
  );
}
