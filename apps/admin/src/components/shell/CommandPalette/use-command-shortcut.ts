import { useEffect, useEffectEvent } from "react";

/** Ctrl/Cmd+K opens the palette from anywhere on the page; the listener is attached once. */
export function useCommandShortcut(onOpenAction: () => void) {
  const open = useEffectEvent(onOpenAction);

  useEffect(() => {
    function handleShortcut(event: globalThis.KeyboardEvent) {
      if (
        event.key.toLowerCase() !== "k" ||
        !(event.ctrlKey || event.metaKey)
      ) {
        return;
      }

      event.preventDefault();
      open();
    }

    window.addEventListener("keydown", handleShortcut);

    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);
}
