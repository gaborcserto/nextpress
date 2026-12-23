import { NextPressWordmark } from "@nextpress/shared/brand";

import { ThemeToggle } from "@/ui/components/ThemeToggle";

import { AuthLanguageMenu } from "./AuthLanguageMenu";

import type { AuthShellProps } from "./AuthShell.types";

// The layout for sign-in, registration and password pages: controls on top, the card below.
export function AuthShell({
  title,
  description,
  icon,
  children,
  asForm = false,
  onSubmitAction,
}: AuthShellProps) {
  const inner = (
    <>
      <header>
        {icon && (
          <span className="mb-3 block text-(--accent-text)" aria-hidden="true">
            {icon}
          </span>
        )}
        <h1 className="admin-page-title">{title}</h1>
        {description && <p className="admin-page-description">{description}</p>}
      </header>
      {children}
    </>
  );

  return (
    <div className="admin-auth">
      <header className="admin-auth-header">
        <div className="admin-auth-controls">
          <AuthLanguageMenu />
          <ThemeToggle />
        </div>
      </header>
      <main className="admin-auth-content">
        <div className="admin-auth-composition">
          <NextPressWordmark tone="page" className="admin-auth-wordmark" />
          {asForm ? (
            <form
              className="admin-auth-panel"
              method="post"
              onSubmit={onSubmitAction}
            >
              {inner}
            </form>
          ) : (
            <div className="admin-auth-panel">{inner}</div>
          )}
        </div>
      </main>
    </div>
  );
}
