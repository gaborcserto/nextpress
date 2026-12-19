import { type ReactNode } from "react";

import styles from "./AdminPageLayout.module.css";
import { AdminHeaderActions } from "../AdminHeaderActions";

type AdminPageLayoutProps = {
  title: string;
  /** Keeps the page heading for assistive technology when the screen shows the content instead. */
  titleHidden?: boolean;
  description?: ReactNode;
  actions?: ReactNode;
  workspace?: "wide" | "editor" | "settings" | "focused";
  children: ReactNode;
};

export function AdminPageLayout({
  title,
  titleHidden = false,
  description,
  actions,
  workspace = "wide",
  children,
}: AdminPageLayoutProps) {
  return (
    <div className="admin-page" data-workspace={workspace}>
      <header className="admin-page-header">
        <div className="admin-page-heading">
          <h1 className={titleHidden ? "sr-only" : "admin-page-title"}>
            {title}
          </h1>
          {description && (
            <div className="admin-page-description">{description}</div>
          )}
        </div>
        {actions && <AdminHeaderActions>{actions}</AdminHeaderActions>}
      </header>
      {children}
    </div>
  );
}

type AdminPageColumnsProps = {
  main: ReactNode;
  aside: ReactNode;
};

/** Editor frame: a main column of cards and a narrower right column of settings. */
export function AdminPageColumns({ main, aside }: AdminPageColumnsProps) {
  return (
    <div className={`admin-writing-workspace ${styles.editorPanels}`}>
      <div className="admin-writing-layout admin-editor-columns">
        <div className="admin-writing-primary">{main}</div>
        <aside className="admin-editor-aside">{aside}</aside>
      </div>
    </div>
  );
}
