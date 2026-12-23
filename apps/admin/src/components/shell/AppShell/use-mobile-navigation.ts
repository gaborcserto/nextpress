import { useLayoutEffect, useRef, useState, type RefObject } from "react";

// The mobile navigation dialog belongs to one path; navigating away closes it.
export function useMobileNavigation(pathname: string, isDesktop: boolean) {
  const [navigationPath, setNavigationPath] = useState<string | null>(null);
  const navigationOpen = navigationPath === pathname && !isDesktop;

  if (navigationPath !== null && !navigationOpen) {
    setNavigationPath(null);
  }

  return {
    navigationOpen,
    open: () => setNavigationPath(pathname),
    close: () => setNavigationPath(null),
  };
}

type FocusOptions = {
  navigationOpen: boolean;
  isDesktop: boolean;
  dialogRef: RefObject<HTMLDialogElement | null>;
  desktopNavRef: RefObject<HTMLDivElement | null>;
};

// Focus moves into the dialog when it opens, and back to the current rail item when a
// desktop layout takes over from it.
export function useNavigationFocus({
  navigationOpen,
  isDesktop,
  dialogRef,
  desktopNavRef,
}: FocusOptions) {
  const previousNavigationOpen = useRef(false);

  useLayoutEffect(() => {
    if (navigationOpen) {
      dialogRef.current?.querySelector("button")?.focus();
    } else if (previousNavigationOpen.current && isDesktop) {
      const rail = desktopNavRef.current;
      const destination =
        rail?.querySelector<HTMLElement>('[aria-current="page"]') ??
        rail?.querySelector<HTMLElement>("nav a");
      destination?.focus();
    }

    previousNavigationOpen.current = navigationOpen;
  }, [navigationOpen, isDesktop, dialogRef, desktopNavRef]);
}
