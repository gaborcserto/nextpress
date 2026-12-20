import { NextPressWordmark } from "@nextpress/shared/brand";
import { FiCheck, FiGlobe } from "react-icons/fi";

import { useLanguage } from "@/lib/i18n/admin-locale";
import { useTranslations } from "@/lib/i18n/use-translations";
import { ThemeToggle } from "@/ui/components/ThemeToggle";
import {
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
} from "@/ui/primitives/Dropdown";

import type { AuthShellProps } from "./AuthShell.types";

export function AuthShell({
  title,
  description,
  icon,
  children,
  asForm = false,
  onSubmitAction,
}: AuthShellProps) {
  const translate = useTranslations();
  const { locale, setLocale } = useLanguage();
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
          <Dropdown>
            <DropdownTrigger
              ariaLabel={translate("general.language.current", {
                language: locale === "hu" ? "Magyar" : "English",
              })}
              className="admin-button-square"
            >
              <FiGlobe size={19} aria-hidden="true" />
            </DropdownTrigger>
            <DropdownMenu aria-label={translate("general.language.admin")}>
              <DropdownItem
                itemKey="en"
                role="menuitemradio"
                aria-checked={locale === "en"}
                endIcon={locale === "en" ? <FiCheck /> : undefined}
                onClick={() => setLocale("en")}
              >
                English
              </DropdownItem>
              <DropdownItem
                itemKey="hu"
                role="menuitemradio"
                aria-checked={locale === "hu"}
                endIcon={locale === "hu" ? <FiCheck /> : undefined}
                onClick={() => setLocale("hu")}
              >
                Magyar
              </DropdownItem>
            </DropdownMenu>
          </Dropdown>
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
