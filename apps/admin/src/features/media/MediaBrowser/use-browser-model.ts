import { collectionParams } from "./media-browser-model";
import { type BrowserProps } from "./media-browser-model";
import { type AssetGridProps } from "./MediaBrowserAssets";
import { useFolderDialog } from "./use-folder-dialog";
import { useLibrarySelection } from "./use-library-selection";
import { useMediaBrowserData } from "./use-media-browser-data";

/** The data, selection and folder state the browser's regions share, derived from one set of props. */
export function useBrowserModel(props: BrowserProps) {
  const {
    query,
    all = false,
    documents = false,
    library,
    onUploadTile,
    view = "grid",
    activeAssetId,
    selected,
    onAsset,
    onSelectionModeChange,
  } = props;
  const libraryPresentation = Boolean(library || onUploadTile);
  const browser = useMediaBrowserData({ query, all, documents });
  const selection = useLibrarySelection(onSelectionModeChange);
  const folders = useFolderDialog({ query, selection });
  const grid: AssetGridProps = {
    view,
    library: Boolean(library),
    selectMode: selection.selectMode,
    selectedIds: selection.selectedIds,
    activeAssetId,
    selected,
    onUploadTile,
    onAsset,
    onToggleAsset: selection.toggleSelectedAsset,
  };

  return {
    props,
    view,
    all,
    documents,
    libraryPresentation,
    formKey: collectionParams(query, all).toString(),
    browser,
    selection,
    folders,
    grid,
    panelOpen: Boolean(props.renderPanel && activeAssetId),
    moveAssets: (ids: string[]) => {
      selection.setSelectedIds(ids);
      folders.moveSelected();
    },
  };
}

export type BrowserModel = ReturnType<typeof useBrowserModel>;
