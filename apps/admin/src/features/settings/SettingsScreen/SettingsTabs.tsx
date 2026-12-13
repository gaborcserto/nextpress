import { useSyncExternalStore, type ReactNode } from "react";

import { useTranslations } from "@/lib/i18n/use-translations";
import { TabPanel, TabStrip } from "@/ui/components/TabStrip";

const sectionIds = [
  "settings-general",
  "settings-publishing",
  "settings-authentication",
] as const;

type SectionId = (typeof sectionIds)[number];
const selectionEvent = "nextpress-settings-selection";

function subscribe(listener: () => void) {
  window.addEventListener("hashchange", listener);
  window.addEventListener("popstate", listener);
  window.addEventListener(selectionEvent, listener);

  return () => {
    window.removeEventListener("hashchange", listener);
    window.removeEventListener("popstate", listener);
    window.removeEventListener(selectionEvent, listener);
  };
}

function defaultSection() {
  return sectionIds[0];
}

function readSection() {
  if (window.location.hash === "#settings-appearance") {
    return defaultSection();
  }

  return (
    sectionIds.find((id) => window.location.hash === `#${id}`) ??
    defaultSection()
  );
}

export function selectSettingsSection(id: string) {
  if (
    !sectionIds.some((sectionId) => sectionId === id) ||
    readSection() === id
  ) {
    return;
  }

  window.history.pushState(null, "", `#${id}`);
  window.dispatchEvent(new Event(selectionEvent));
}

export function useSettingsSection() {
  return useSyncExternalStore(subscribe, readSection, defaultSection);
}

export function SettingsTabs({ active }: { active: SectionId }) {
  const text = useTranslations("settings");
  const sections = [
    { id: sectionIds[0], label: text("generalTab") },
    { id: sectionIds[1], label: text("publishingTab") },
    { id: sectionIds[2], label: text("authenticationTab") },
  ];

  return (
    <TabStrip
      label={text("sectionsLabel")}
      active={active}
      tabs={sections.map((section) => ({ ...section, panelId: section.id }))}
      onSelect={selectSettingsSection}
    />
  );
}

export function SettingsPanel({
  id,
  active,
  className,
  children,
}: {
  id: SectionId;
  active: SectionId;
  className?: string;
  children: ReactNode;
}) {
  return (
    <TabPanel id={id} active={id === active} className={className}>
      {children}
    </TabPanel>
  );
}
