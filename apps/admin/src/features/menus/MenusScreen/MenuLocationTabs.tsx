import { NavigationLocationSchema } from "@nextpress/shared/api-contracts";

import { TabPanel, TabStrip } from "@/ui/components/TabStrip";

import type { ReactNode } from "react";

import type { MenuLocation, MenuTranslate } from "./menu-types";

type MenuLocationTabsProps = {
  sidebarSupported: boolean;
  activeLocation: MenuLocation;
  onSelect: (location: MenuLocation) => void;
  translate: MenuTranslate;
  children: ReactNode;
};

// One tab per menu location. Only the active location's panel carries content; the
// other panels stay mounted and empty so the tab relationships remain valid.
export function MenuLocationTabs({
  sidebarSupported,
  activeLocation,
  onSelect,
  translate,
  children,
}: MenuLocationTabsProps) {
  const locations = NavigationLocationSchema.options.filter(
    (location) => location !== "sidebar" || sidebarSupported,
  );

  return (
    <>
      <TabStrip
        label={translate("menus.menuLocations")}
        active={activeLocation}
        tabs={locations.map((id) => ({
          id,
          panelId: `menu-location-${id}`,
          label: translate(`menus.location.${id}`),
        }))}
        onSelect={onSelect}
      />
      {locations
        .filter((id) => id !== activeLocation)
        .map((id) => (
          <TabPanel key={id} id={`menu-location-${id}`} active={false} />
        ))}
      <TabPanel id={`menu-location-${activeLocation}`} active>
        {children}
      </TabPanel>
    </>
  );
}
