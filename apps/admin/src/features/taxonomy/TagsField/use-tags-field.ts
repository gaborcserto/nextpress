import { useEffect, useEffectEvent, useRef, useState } from "react";

import type { TagValue } from "../tag.types";
import type { TagsFieldProps } from "./TagsField.types";

type TagsFieldError = "taxonomy.tagLoadError" | "taxonomy.tagSaveError";

/** Managed mode: loads the entity's tags once per entity; a superseded request never writes state. */
function useEntityTagsLoad({
  entityId,
  isControlled,
  loadEntityTagsAction,
  onLoadedAction,
  onErrorAction,
}: {
  entityId: TagsFieldProps["entityId"];
  isControlled: boolean;
  loadEntityTagsAction: TagsFieldProps["loadEntityTagsAction"];
  onLoadedAction: (tags: TagValue[]) => void;
  onErrorAction: (error: TagsFieldError) => void;
}) {
  const [loadingInitial, setLoadingInitial] = useState<boolean>(
    Boolean(entityId && loadEntityTagsAction),
  );
  const handleLoaded = useEffectEvent(onLoadedAction);
  const handleError = useEffectEvent(onErrorAction);

  useEffect(() => {
    const id = entityId?.trim();

    if (!id || !loadEntityTagsAction) {
      return;
    }

    let cancelled = false;

    (async () => {
      setLoadingInitial(true);

      try {
        const loaded = await loadEntityTagsAction(id);

        if (!cancelled) {
          handleLoaded(loaded);
        }
      } catch {
        if (!cancelled) {
          handleError("taxonomy.tagLoadError");
        }
      } finally {
        if (!cancelled) {
          setLoadingInitial(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [entityId, isControlled, loadEntityTagsAction]);

  return loadingInitial;
}

/** The tags the field shows: the parent's list when controlled, otherwise the field's own copy. */
function useTagsValue({
  value,
  defaultValue,
  onChangeAction,
}: Pick<TagsFieldProps, "value" | "defaultValue" | "onChangeAction">) {
  const isControlled = typeof value !== "undefined";
  const onChangeRef = useRef(onChangeAction);

  useEffect(() => {
    onChangeRef.current = onChangeAction;
  }, [onChangeAction]);

  const [internalTags, setInternalTags] = useState<TagValue[]>(
    defaultValue ?? [],
  );
  const tags = isControlled ? (value ?? []) : internalTags;

  return { tags, isControlled, internalTags, setInternalTags, onChangeRef };
}

/** Tag state for the field: controlled by the parent, or internal, with optional persistence per entity. */
export function useTagsField({
  entityId,
  value,
  defaultValue,
  onChangeAction,
  loadEntityTagsAction,
  updateEntityTagsAction,
  persist,
}: Pick<
  TagsFieldProps,
  | "entityId"
  | "value"
  | "defaultValue"
  | "onChangeAction"
  | "loadEntityTagsAction"
  | "updateEntityTagsAction"
  | "persist"
>) {
  const { tags, isControlled, setInternalTags, onChangeRef } = useTagsValue({
    value,
    defaultValue,
    onChangeAction,
  });
  const [error, setError] = useState<TagsFieldError | null>(null);
  const [saving, setSaving] = useState<boolean>(false);
  const savingRef = useRef(false);

  const loadingInitial = useEntityTagsLoad({
    entityId,
    isControlled,
    loadEntityTagsAction,
    onLoadedAction: (loaded) => {
      // A controlled field reports the loaded tags to its parent; otherwise it keeps them itself.
      if (!isControlled) {
        setInternalTags(loaded);
      }

      onChangeRef.current?.(loaded);
    },
    onErrorAction: setError,
  });

  const setTags = (next: TagValue[]) =>
    persistTags({
      next,
      previous: tags,
      entityId,
      persist,
      updateEntityTagsAction,
      isControlled,
      setInternalTags,
      setSaving,
      savingRef,
      setError,
      onChangeAction,
    });

  return { tags, setTags, loadingInitial, saving, error };
}

/** Keeps the new list locally (or hands it to the controlled parent), then saves it when the field is persisted. */
async function persistTags({
  next,
  previous,
  entityId,
  persist,
  updateEntityTagsAction,
  isControlled,
  setInternalTags,
  setSaving,
  savingRef,
  setError,
  onChangeAction,
}: {
  next: TagValue[];
  previous: TagValue[];
  entityId: TagsFieldProps["entityId"];
  persist: boolean | undefined;
  updateEntityTagsAction: TagsFieldProps["updateEntityTagsAction"];
  isControlled: boolean;
  setInternalTags: (tags: TagValue[]) => void;
  setSaving: (saving: boolean) => void;
  savingRef: { current: boolean };
  setError: (error: TagsFieldError | null) => void;
  onChangeAction: TagsFieldProps["onChangeAction"];
}) {
  if (savingRef.current) {
    return;
  }

  setError(null);

  if (!isControlled) {
    setInternalTags(next);
  }

  onChangeAction?.(next);

  const id = entityId?.trim();

  if (!id || !persist || !updateEntityTagsAction) {
    return;
  }

  savingRef.current = true;
  setSaving(true);

  try {
    await updateEntityTagsAction(
      id,
      next.map((t) => t.id),
    );
  } catch {
    if (!isControlled) {
      setInternalTags(previous);
    }

    onChangeAction?.(previous);
    setError("taxonomy.tagSaveError");
  } finally {
    savingRef.current = false;
    setSaving(false);
  }
}
