import { type ReactNode } from "react";

import styles from "./MediaBrowser.module.css";

/** The bordered browser surface: toolbar, the scrolling body with folders and files, and the footer. */
export function MediaBrowserSurface({
  library,
  onUploadTile,
  toolbar,
  folders,
  assets,
  footer,
  panelOpen,
}: {
  library: boolean | undefined;
  onUploadTile?: () => void;
  toolbar: ReactNode;
  folders: ReactNode;
  assets: ReactNode;
  footer: ReactNode;
  panelOpen: boolean;
}) {
  return (
    <div
      className={styles.surface}
      data-library={library || undefined}
      data-upload-selection={(!library && Boolean(onUploadTile)) || undefined}
    >
      {toolbar}
      <div className={styles.body} data-panel={panelOpen}>
        <div className={styles.content}>
          {folders}
          {assets}
        </div>
      </div>
      {footer}
    </div>
  );
}
