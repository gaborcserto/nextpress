import { type BrowserProps } from "./media-browser-model";
import styles from "./MediaBrowser.module.css";
import { MediaBrowserAssets } from "./MediaBrowserAssets";
import { MediaBrowserFolders } from "./MediaBrowserFolders";
import { MediaBrowserFooter } from "./MediaBrowserFooter";
import { MediaBrowserSurface } from "./MediaBrowserSurface";
import { MediaBrowserToolbar } from "./MediaBrowserToolbar";
import { MediaFolderDialogs } from "./MediaFolderDialogs";
import { type BrowserModel, useBrowserModel } from "./use-browser-model";
import { MediaUploads } from "../MediaUploads/MediaUploads";

export { initialMediaQuery } from "./media-browser-model";

/** The media browser: toolbar, folders, file area and details panel, with folder dialogs. */
export function MediaBrowser(props: BrowserProps) {
  const model = useBrowserModel(props);
  const { showUploads = true, library, onUploadTile, renderPanel } = props;

  return (
    <div className="grid min-w-0 gap-4">
      {showUploads && (
        <MediaUploads
          all={model.all}
          documents={model.documents}
          onAssetUploaded={() => void model.browser.mutate()}
          onUploaded={() => void model.browser.mutate()}
        />
      )}
      <div className={styles.layout} data-panel={false}>
        <MediaBrowserSurface
          library={library}
          onUploadTile={onUploadTile}
          panelOpen={model.panelOpen}
          toolbar={<BrowserToolbar model={model} />}
          folders={<BrowserFolders model={model} />}
          assets={<BrowserAssets model={model} />}
          footer={<BrowserFooter model={model} />}
        />
        {renderPanel?.({ moveAssets: model.moveAssets })}
      </div>
      <MediaFolderDialogs folders={model.folders} />
    </div>
  );
}

function BrowserToolbar({ model }: { model: BrowserModel }) {
  const { query, onQuery, onView, kindControl } = model.props;

  return (
    <MediaBrowserToolbar
      query={query}
      onQuery={onQuery}
      view={model.view}
      onView={onView}
      libraryPresentation={model.libraryPresentation}
      documents={model.documents}
      all={model.all}
      kindControl={kindControl}
      formKey={model.formKey}
    />
  );
}

function BrowserFolders({ model }: { model: BrowserModel }) {
  const { query, onQuery, library, canManageFolders = false } = model.props;

  return (
    <MediaBrowserFolders
      browser={model.browser}
      query={query}
      onQuery={onQuery}
      library={Boolean(library)}
      canManageFolders={canManageFolders}
      folders={model.folders}
      selection={model.selection}
    />
  );
}

function BrowserAssets({ model }: { model: BrowserModel }) {
  const { query, onQuery, dropAreaProps, dropOverlay } = model.props;

  return (
    <MediaBrowserAssets
      browser={model.browser}
      query={query}
      onQuery={onQuery}
      documents={model.documents}
      grid={model.grid}
      dropAreaProps={dropAreaProps}
      dropOverlay={dropOverlay}
    />
  );
}

function BrowserFooter({ model }: { model: BrowserModel }) {
  const { library, activeAssetId } = model.props;

  if (!model.libraryPresentation) {
    return null;
  }

  return (
    <MediaBrowserFooter
      childFolderCount={model.browser.childFolders.length}
      fileCount={model.browser.data?.items.length}
      library={Boolean(library)}
      selectMode={model.selection.selectMode}
      selectedCount={model.selection.selectedIds.length}
      activeAssetId={activeAssetId}
    />
  );
}
