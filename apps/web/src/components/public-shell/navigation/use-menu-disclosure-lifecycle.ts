import { useEffect, type RefObject } from "react";

import { positionPanel } from "./menu-disclosure-behavior";

// Closes the dropdown on any press outside it, and keeps its panel aligned on resize.
export function useMenuDisclosureLifecycle(
  disclosure: RefObject<HTMLDetailsElement | null>,
) {
  useEffect(() => {
    function closeOnOutsideClick(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !disclosure.current?.contains(event.target)
      ) {
        if (disclosure.current) {
          disclosure.current.open = false;
        }
      }
    }

    const reposition = () => positionPanel(disclosure.current);

    document.addEventListener("pointerdown", closeOnOutsideClick);
    window.addEventListener("resize", reposition);

    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      window.removeEventListener("resize", reposition);
    };
  }, [disclosure]);
}
