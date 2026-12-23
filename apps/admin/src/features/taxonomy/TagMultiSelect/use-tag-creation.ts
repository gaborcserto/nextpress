import { useRef, useState } from "react";

import type { TagCreateFn, TagValue } from "../tag.types";

/**
 * Creates a tag from the typed query. While a creation is in flight, further attempts are ignored,
 * and the query cannot be submitted while the option search is loading or failed.
 */
export function useTagCreation({
  createTagAction,
  trimmedQuery,
  blocked,
  onCreatedAction,
}: {
  createTagAction: TagCreateFn | undefined;
  trimmedQuery: string;
  blocked: boolean;
  onCreatedAction: (tag: TagValue) => void;
}) {
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<
    "taxonomy.tagCreateError" | null
  >(null);
  const creatingRef = useRef(false);

  async function createTag(): Promise<void> {
    if (!createTagAction || !trimmedQuery || blocked || creatingRef.current) {
      return;
    }

    creatingRef.current = true;
    setCreating(true);
    setCreateError(null);

    try {
      onCreatedAction(await createTagAction(trimmedQuery));
    } catch {
      setCreateError("taxonomy.tagCreateError");
    } finally {
      creatingRef.current = false;
      setCreating(false);
    }
  }

  return { creating, createError, creatingRef, createTag };
}

export type TagCreation = ReturnType<typeof useTagCreation>;
