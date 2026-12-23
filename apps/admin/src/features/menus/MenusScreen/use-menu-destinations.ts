import { useEffect, useState } from "react";

import { loadMenuDestinations } from "./menu-destinations";

import type { MenuDestinationData } from "./menu-destinations";
import type { MenuTranslate } from "./menu-types";

const emptyDestinations: MenuDestinationData = {
  groups: [],
  destinations: [],
  taxonomies: [],
};
const searchDebounceMs = 200;

// Destination lists follow the picker search; a stale response is discarded
// by aborting the previous request when the search or locale changes.
export function useMenuDestinations(search: string, translate: MenuTranslate) {
  const [loaded, setLoaded] = useState(emptyDestinations);
  const [destinationError, setDestinationError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      loadMenuDestinations(search, translate, controller.signal)
        .then((data) => {
          if (!controller.signal.aborted) {
            setLoaded(data);
            setDestinationError(false);
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setDestinationError(true);
          }
        });
    }, searchDebounceMs);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [translate, search]);

  return { ...loaded, destinationError };
}
