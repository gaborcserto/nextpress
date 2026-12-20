/**
 * Pure list operations for homepage selections. The server validates the same rules on save;
 * these keep the editor from ever building a duplicate or oversized selection.
 */

export type AddSelectionResult =
  | { ok: true; ids: string[] }
  | { ok: false; reason: "duplicate" | "limit" };

export function addSelection(
  ids: readonly string[],
  id: string,
  max: number,
): AddSelectionResult {
  if (ids.includes(id)) {
    return { ok: false, reason: "duplicate" };
  }

  if (ids.length >= max) {
    return { ok: false, reason: "limit" };
  }

  return { ok: true, ids: [...ids, id] };
}

export function removeSelection(ids: readonly string[], id: string): string[] {
  return ids.filter((item) => item !== id);
}

/** Moves the item at `from` to `to`; out-of-range or no-op moves return the original order. */
export function moveSelection(
  ids: readonly string[],
  from: number,
  to: number,
): string[] {
  if (
    from === to ||
    from < 0 ||
    to < 0 ||
    from >= ids.length ||
    to >= ids.length
  ) {
    return [...ids];
  }

  const next = [...ids];
  const [moved] = next.splice(from, 1);

  if (moved !== undefined) {
    next.splice(to, 0, moved);
  }

  return next;
}
