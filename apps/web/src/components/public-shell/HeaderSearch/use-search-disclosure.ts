import { useEffect, useState, type RefObject } from "react";

type DisclosureOptions = {
  pathname: string;
  container: RefObject<HTMLDivElement | null>;
  trigger: RefObject<HTMLButtonElement | null>;
  input: RefObject<HTMLInputElement | null>;
};

// The search panel: a disclosure on small screens, always visible on desktop. It closes on
// navigation, on a press outside, and when the breakpoint changes.
export function useSearchDisclosure({
  pathname,
  container,
  trigger,
  input,
}: DisclosureOptions) {
  const [desktop, setDesktop] = useState(true);
  const [open, setOpen] = useState(false);
  const [previousPath, setPreviousPath] = useState(pathname);

  useEffect(() => {
    if (!open) {
      return;
    }

    input.current?.focus();

    function dismiss(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !container.current?.contains(event.target)
      ) {
        setOpen(false);
        trigger.current?.focus();
      }
    }

    document.addEventListener("pointerdown", dismiss);

    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open, container, trigger, input]);

  useEffect(() => {
    const breakpoint = window.matchMedia("(min-width: 56rem)");

    function reset() {
      setDesktop(breakpoint.matches);
      setOpen(false);
    }

    reset();
    breakpoint.addEventListener("change", reset);

    return () => breakpoint.removeEventListener("change", reset);
  }, []);

  if (previousPath !== pathname) {
    setPreviousPath(pathname);
    setOpen(false);
  }

  return { desktop, open, setOpen };
}
