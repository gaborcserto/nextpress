// Pointer hover opens and closes dropdowns only where a fine pointer can hover the menu.
function isDesktopHover(event: { pointerType: string }) {
  return (
    event.pointerType === "mouse" &&
    window.matchMedia("(min-width: 56rem)").matches
  );
}

// Re-aligns an open panel that would overflow the viewport on either side.
export function positionPanel(current: HTMLDetailsElement | null) {
  const panel = current?.querySelector<HTMLElement>(":scope > ul");

  if (!current?.open || !panel) {
    return;
  }

  const bounds = panel.getBoundingClientRect();
  const align =
    bounds.left < 8
      ? "start"
      : bounds.right > window.innerWidth - 8
        ? "end"
        : current.dataset.align;

  current.dataset.collisionAlign = align;
}

// Only one dropdown among siblings stays open at a time.
export function keepOneDropdownOpen(current: HTMLDetailsElement | null) {
  if (!current?.open) {
    return;
  }

  const siblingList = current.closest("li")?.parentElement;

  siblingList?.querySelectorAll("details[open]").forEach((other) => {
    if (
      other !== current &&
      other.closest("li")?.parentElement === siblingList
    ) {
      other.removeAttribute("open");
    }
  });
}

// Escape closes the open dropdown and returns focus to its summary.
export function closeOnEscape(event: {
  key: string;
  currentTarget: HTMLDetailsElement;
  stopPropagation: () => void;
}) {
  const details = event.currentTarget;

  if (event.key === "Escape" && details.open) {
    event.stopPropagation();
    details.open = false;
    details.querySelector("summary")?.focus();
  }
}

export function openOnDesktopHover(
  event: { pointerType: string },
  disclosure: HTMLDetailsElement | null,
) {
  if (isDesktopHover(event) && disclosure) {
    disclosure.open = true;
  }
}

// Leaving a hovered dropdown closes it unless keyboard focus is still inside.
export function closeAfterDesktopHover(
  event: { pointerType: string },
  current: HTMLDetailsElement | null,
) {
  if (
    isDesktopHover(event) &&
    current &&
    !current.contains(document.activeElement)
  ) {
    current.open = false;
  }
}
