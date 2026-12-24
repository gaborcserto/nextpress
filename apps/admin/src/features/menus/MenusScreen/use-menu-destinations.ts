import { useEffect, useMemo, useRef, useState } from "react";

import {
  buildMenuDestinations,
  loadMenuDestinationPages,
  loadMenuSourceNextPage,
} from "./menu-destinations";

import type {
  MenuDestinationData,
  MenuDestinationLoad,
  MenuSourceKind,
} from "./menu-destinations";
import type { MenuTranslate } from "./menu-types";

type LoadedDestinations = MenuDestinationLoad & { search: string };

/** The picker data plus the paging state the destination lists expose. */
export type MenuDestinations = MenuDestinationData & {
  destinationError: boolean;
  loadingMore: MenuSourceKind | null;
  loadMore: (kind: MenuSourceKind) => void;
};

const emptyDestinations: MenuDestinationData = {
  groups: [],
  destinations: [],
  taxonomies: [],
};
const searchDebounceMs = 200;

/**
 * Destination lists follow the picker search. Each list starts with its first page; "load more" appends
 * the next bounded page and the groups are rebuilt from every loaded entry, so a page's hierarchy
 * resolves against all of its parents. A search change aborts any pending page.
 */
export function useMenuDestinations(
  search: string,
  translate: MenuTranslate,
): MenuDestinations {
  const [loaded, setLoaded] = useState<LoadedDestinations | null>(null);
  const [destinationError, setDestinationError] = useState(false);
  const [loadingMore, setLoadingMore] = useState<MenuSourceKind | null>(null);
  const pendingMore = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      loadMenuDestinationPages(search, controller.signal)
        .then((data) => {
          if (!controller.signal.aborted) {
            setLoaded({ ...data, search });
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
      pendingMore.current?.abort();
      setLoadingMore(null);
    };
  }, [search]);

  const data = useMemo(
    () =>
      loaded
        ? buildMenuDestinations(loaded.sources, loaded.nextPages, translate)
        : emptyDestinations,
    [loaded, translate],
  );

  function loadMore(kind: MenuSourceKind) {
    const page = loaded?.nextPages[kind];

    if (!loaded || page === null || page === undefined || loadingMore) {
      return;
    }

    const controller = new AbortController();
    pendingMore.current = controller;
    setLoadingMore(kind);

    loadMenuSourceNextPage(kind, loaded.search, page, controller.signal)
      .then((next) => {
        if (controller.signal.aborted) {
          return;
        }

        setLoaded((current) =>
          current && current.search === loaded.search
            ? {
                ...current,
                sources: {
                  ...current.sources,
                  [kind]: [...current.sources[kind], ...next.items],
                },
                nextPages: { ...current.nextPages, [kind]: next.nextPage },
              }
            : current,
        );
        setDestinationError(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setDestinationError(true);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadingMore(null);
        }
      });
  }

  return { ...data, destinationError, loadingMore, loadMore };
}
