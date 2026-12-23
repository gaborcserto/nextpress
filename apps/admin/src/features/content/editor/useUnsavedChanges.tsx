import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useTranslations } from "@/lib/i18n/use-translations";
import { ConfirmDialog } from "@/ui/primitives/ConfirmDialog";

import { editorSnapshot } from "./editor-snapshot";

/** Mount only after authoritative initial data is ready; reset only on accepted writes. */
export function useUnsavedChanges<T extends { tags: unknown }>(
  values: T,
  persistedTags: boolean,
  dirtyOverride?: boolean,
) {
  const router = useRouter();
  const [cache] = useState(() => new WeakMap<object, string>());
  const snapshot = useMemo(
    () => editorSnapshot(values, persistedTags, cache),
    [values, persistedTags, cache],
  );
  const [baseline, setBaseline] = useState(snapshot);
  const dirty = dirtyOverride ?? snapshot !== baseline;
  const navigation = usePendingNavigation(dirty, snapshot);

  useLeaveGuard({
    dirty,
    leaving: navigation.leaving,
    router,
    requestNavigation: navigation.requestNavigation,
  });

  return {
    dirty,
    markSaved: (saved?: T) =>
      setBaseline(
        saved ? editorSnapshot(saved, persistedTags, cache) : snapshot,
      ),
    requestNavigation: navigation.requestNavigation,
    dialog: (
      <UnsavedChangesDialog
        open={navigation.open}
        onStay={navigation.stay}
        onLeave={navigation.leave}
        persistedTags={persistedTags}
        privateSaveOutstanding={dirtyOverride !== undefined}
      />
    ),
  };
}

/**
 * Holds the in-app navigation that waits for the discard decision. A snapshot change means the
 * editor saved or loaded new values, so a previous decision no longer applies.
 */
function usePendingNavigation(dirty: boolean, snapshot: string) {
  const [open, setOpen] = useState(false);
  const leaving = useRef(false);
  const destination = useRef<(() => void) | null>(null);

  useEffect(() => {
    leaving.current = false;
  }, [snapshot]);

  const requestNavigation = useCallback(
    (action: () => void) => {
      if (!dirty) {
        action();

        return;
      }

      if (destination.current) {
        return;
      }

      destination.current = action;
      setOpen(true);
    },
    [dirty],
  );

  const stay = () => {
    destination.current = null;
    setOpen(false);
  };

  const leave = () => {
    const action = destination.current;
    destination.current = null;
    setOpen(false);
    leaving.current = true;
    action?.();
  };

  return { open, leaving, requestNavigation, stay, leave };
}

/** Warns on tab close and asks before an in-app link leaves the editor while there are unsaved changes. */
function useLeaveGuard({
  dirty,
  leaving,
  router,
  requestNavigation,
}: {
  dirty: boolean;
  leaving: { current: boolean };
  router: ReturnType<typeof useRouter>;
  requestNavigation: (action: () => void) => void;
}) {
  useEffect(() => {
    if (!dirty) {
      return;
    }

    const warn = (event: BeforeUnloadEvent) => {
      if (leaving.current) {
        return;
      }

      event.preventDefault();
      event.returnValue = "";
    };

    const intercept = (event: MouseEvent) => {
      const url = internalLinkTarget(event);

      if (!url) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      requestNavigation(() =>
        router.push(url.pathname + url.search + url.hash),
      );
    };

    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", intercept, true);

    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", intercept, true);
    };
  }, [dirty, leaving, router, requestNavigation]);
}

/** The same-origin, same-tab link a plain click would follow, or null when the browser should handle it. */
function internalLinkTarget(event: MouseEvent): URL | null {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return null;
  }

  const anchor =
    event.target instanceof Element ? event.target.closest("a[href]") : null;

  if (
    !(anchor instanceof HTMLAnchorElement) ||
    anchor.download ||
    (anchor.target && anchor.target !== "_self")
  ) {
    return null;
  }

  const url = new URL(anchor.href);

  if (
    url.origin !== location.origin ||
    (url.pathname === location.pathname && url.search === location.search)
  ) {
    return null;
  }

  return url;
}

function UnsavedChangesDialog({
  open,
  onStay,
  onLeave,
  persistedTags,
  privateSaveOutstanding,
}: {
  open: boolean;
  onStay: () => void;
  onLeave: () => void;
  persistedTags: boolean;
  privateSaveOutstanding: boolean;
}) {
  const translate = useTranslations();

  return (
    <ConfirmDialog
      open={open}
      title={translate("content.discardChangesTitle")}
      cancelLabel={translate("content.stayAndEdit")}
      confirmLabel={translate("content.discardAndLeave")}
      confirmColor="error"
      onCancelAction={onStay}
      onConfirmAction={onLeave}
    >
      {translate("content.unsavedChangesLost")}
      {privateSaveOutstanding &&
        " An outstanding private save may still finish; reloading recovers the last persisted state."}
      {persistedTags && " Tags already saved are not undone."}
    </ConfirmDialog>
  );
}
