"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";

import { setAdminLocale, useAdminLocale } from "@/lib/i18n/admin-locale";
import {
  changePreference,
  subscribeToTheme,
  themeModes,
  themePreference,
} from "@/ui/components/ThemeToggle/ThemeToggle";
import { Select } from "@/ui/primitives";
import { ExpandablePanel } from "@/ui/primitives/ExpandablePanel";

import type { AdminLocale, AdminTranslate } from "@/lib/i18n/messages";

type ThemeValue = (typeof themeModes)[number]["value"];

const languages: readonly { value: AdminLocale; label: string }[] = [
  { value: "en", label: "English" },
  { value: "hu", label: "Magyar" },
];

// Personal preferences apply at once and share state with the header controls, so they are not part of Save.
// Reaching this section from the user menu (#preferences) opens it and brings it into view.
export function PreferencesSection({
  translate,
}: {
  translate: AdminTranslate;
}) {
  const locale = useAdminLocale();
  const theme = useSyncExternalStore(
    subscribeToTheme,
    themePreference,
    () => "system",
  );
  const panelRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    if (window.location.hash !== "#preferences" || !panelRef.current) {
      return;
    }

    panelRef.current.open = true;
    panelRef.current.scrollIntoView({ block: "start" });
  }, []);

  return (
    <div id="preferences" className="scroll-mt-4">
      <ExpandablePanel
        detailsRef={panelRef}
        title={translate("profile.preferences")}
        description={translate("profile.preferencesHint")}
      >
        <div className="grid max-w-md gap-4 pt-2">
          <Select
            label={translate("profile.adminLanguage")}
            value={locale}
            options={languages.map((item) => ({
              value: item.value,
              label: item.label,
            }))}
            onChangeAction={(value) => {
              if (value === "en" || value === "hu") {
                setAdminLocale(value);
              }
            }}
          />
          <Select
            label={translate("profile.adminTheme")}
            value={theme}
            options={themeModes.map((mode) => ({
              value: mode.value,
              label: translate(mode.label),
            }))}
            onChangeAction={(value) => {
              const mode = themeModes.find(
                (candidate) => candidate.value === value,
              );

              if (mode) {
                changePreference(mode.value as ThemeValue);
              }
            }}
          />
        </div>
      </ExpandablePanel>
    </div>
  );
}
