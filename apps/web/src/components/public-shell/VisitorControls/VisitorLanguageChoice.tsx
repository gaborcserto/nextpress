import { IoGlobeOutline } from "react-icons/io5";

import { isLocale } from "@/lib/i18n/messages";
import { localizedHref } from "@/lib/i18n/routing";

import { PreferenceChoice } from "../PreferenceChoice";
import { savePreference } from "./visitor-preferences";

import type { useMessages } from "@/lib/i18n/client";

// Switching language reloads the document so the server renders the new locale and its metadata.
function changeLanguage(value: string) {
  if (!isLocale(value)) {
    return;
  }

  savePreference("np-locale", value);
  const location = new URL(window.location.href);

  if (location.pathname === "/live-preview") {
    location.searchParams.set("locale", value);
    window.location.assign(location);

    return;
  }

  window.location.assign(
    localizedHref(
      window.location.pathname + window.location.search + window.location.hash,
      value,
    ),
  );
}

export function VisitorLanguageChoice({
  locale,
  text,
}: {
  locale: string;
  text: ReturnType<typeof useMessages>;
}) {
  return (
    <PreferenceChoice
      label={text["language.label"]}
      value={locale}
      onChange={changeLanguage}
      icon={<IoGlobeOutline aria-hidden="true" />}
      options={[
        { value: "en", label: text["language.english"], lang: "en" },
        { value: "hu", label: text["language.hungarian"], lang: "hu" },
      ]}
    />
  );
}
