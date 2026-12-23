import { useEffect, useState } from "react";

/**
 * Chooses where toasts render: the newest open modal dialog, so they stay
 * visible above it, or the document body when no modal is open.
 */
export function usePortalTarget() {
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);

  useEffect(() => {
    let dialogs: HTMLDialogElement[] = [];

    const syncDialogs = () => {
      const openDialogs = Array.from(
        document.querySelectorAll<HTMLDialogElement>("dialog:modal"),
      );
      dialogs = dialogs.filter((dialog) => openDialogs.includes(dialog));

      for (const dialog of openDialogs) {
        if (!dialogs.includes(dialog)) {
          dialogs.push(dialog);
        }
      }

      setPortalTarget(dialogs.at(-1) ?? document.body);
    };

    syncDialogs();
    const observer = new MutationObserver(syncDialogs);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["open"],
    });

    return () => observer.disconnect();
  }, []);

  return portalTarget;
}
