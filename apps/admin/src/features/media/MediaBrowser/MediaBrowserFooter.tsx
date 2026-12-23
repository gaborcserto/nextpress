import { useFormatter, useTranslations } from "@/lib/i18n/use-translations";

import styles from "./MediaBrowser.module.css";

/** Counts and hints under the library: folders, files, the upload limits and the current selection state. */
export function MediaBrowserFooter({
  childFolderCount,
  fileCount,
  library,
  selectMode,
  selectedCount,
  activeAssetId,
}: {
  childFolderCount: number;
  fileCount: number | undefined;
  library: boolean;
  selectMode: boolean;
  selectedCount: number;
  activeAssetId?: string;
}) {
  const text = useTranslations("media");
  const { number } = useFormatter();

  return (
    <footer className={styles.footer}>
      <span>
        {text(childFolderCount === 1 ? "folderCountOne" : "folderCountOther", {
          count: number(childFolderCount),
        })}
        {" · "}
        {text(fileCount === 1 ? "fileCountOne" : "fileCountOther", {
          count: number(fileCount ?? 0),
        })}
        {" · "}
        {text("uploadLimits")}
        {!selectMode && (
          <span className={styles.uploadHint}>{text("uploadDropHint")}</span>
        )}
      </span>
      <span>
        {selectMode
          ? text("selectedCount", { count: number(selectedCount) })
          : !library
            ? text("selectionGuidance")
            : activeAssetId
              ? null
              : text("clickForDetails")}
      </span>
    </footer>
  );
}
