import { useState } from "react";

import type { MenuLocation } from "./menu-types";

type LocationOptions = {
  dirty: boolean;
  onActivate: (location: MenuLocation) => void;
};

// Location tabs. Leaving a location with unsaved changes asks first; the request is
// held until the user confirms or dismisses the discard dialog.
export function useMenuLocation({ dirty, onActivate }: LocationOptions) {
  const [activeLocation, setActiveLocation] = useState<MenuLocation>("header");
  const [requestedLocation, setRequestedLocation] =
    useState<MenuLocation | null>(null);

  function activate(location: MenuLocation) {
    setActiveLocation(location);
    onActivate(location);
  }

  function selectLocation(location: MenuLocation) {
    if (location === activeLocation) {
      return;
    }

    if (dirty) {
      setRequestedLocation(location);

      return;
    }

    activate(location);
  }

  function confirmLocation() {
    if (requestedLocation) {
      activate(requestedLocation);
      setRequestedLocation(null);
    }
  }

  return {
    activeLocation,
    requestedLocation,
    selectLocation,
    confirmLocation,
    dismissLocation: () => setRequestedLocation(null),
  };
}
