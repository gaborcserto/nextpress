/** Rows must carry `data-sortable-id` and `data-sortable-depth`, and sit directly in a `data-sortable-list`. */
export function rowsIn(list: HTMLElement) {
  return Array.from(
    list.querySelectorAll<HTMLElement>(":scope > [data-sortable-id]"),
  );
}

export function captureRowPositions(list: HTMLElement | null) {
  return list
    ? new Map(
        rowsIn(list).map((row) => [
          row.dataset.sortableId ?? "",
          row.getBoundingClientRect(),
        ]),
      )
    : null;
}

function rowDepth(row: HTMLElement) {
  return Number(row.dataset.sortableDepth ?? -1);
}

// The row under the pointer and the number of rows above it, measured at their midpoints.
export function slotAt(rows: HTMLElement[], clientY: number) {
  const hovered = rows.find((row) => {
    const bounds = row.getBoundingClientRect();

    return clientY >= bounds.top && clientY <= bounds.bottom;
  });
  const index = rows.findIndex(
    (row) =>
      clientY <
      row.getBoundingClientRect().top + row.getBoundingClientRect().height / 2,
  );

  return {
    slotIndex: index < 0 ? rows.length : index,
    hovered: hovered
      ? { id: hovered.dataset.sortableId ?? "", depth: rowDepth(hovered) }
      : undefined,
  };
}

// Animates each row from its previous position to its new one, unless the user prefers reduced motion.
export function animateRowsFrom(
  list: HTMLElement,
  previous: Map<string, DOMRect>,
) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return;
  }

  for (const row of rowsIn(list)) {
    const before = previous.get(row.dataset.sortableId ?? "");

    if (!before) {
      continue;
    }

    const after = row.getBoundingClientRect();
    const x = before.left - after.left;
    const y = before.top - after.top;

    if (x || y) {
      row.animate(
        [
          { transform: `translate(${x}px, ${y}px)` },
          { transform: "translate(0, 0)" },
        ],
        { duration: 180, easing: "ease-out" },
      );
    }
  }
}
