import { FiCheck, FiGlobe } from "react-icons/fi";

import { useLanguage } from "@/lib/i18n/admin-locale";
import { useTranslations } from "@/lib/i18n/use-translations";
import {
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
} from "@/ui/primitives/Dropdown";

// The interface language, offered before sign-in so people can read the form in their language.
export function AuthLanguageMenu() {
  const translate = useTranslations();
  const { locale, setLocale } = useLanguage();

  return (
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
  );
}
