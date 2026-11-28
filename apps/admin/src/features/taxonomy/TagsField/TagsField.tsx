"use client";

import { pluralCategory } from "@nextpress/shared/i18n";
import { useEffect, useRef, useState } from "react";

import { useAdminLocale } from "@/lib/i18n/admin-locale";
import { useTranslations } from "@/lib/i18n/use-translations";

import { TagMultiSelect } from "../TagMultiSelect";

import type { TagValue } from "../tag.types";
import type { TagsFieldProps } from "./TagsField.types";

export default function TagsField({
  entityId,
  value,
  defaultValue,
  onChangeAction,
  loadOptionsAction,
  createTagAction,
  loadEntityTagsAction,
  updateEntityTagsAction,
  label: providedLabel,
  placeholder: providedPlaceholder,
  persist = true,
}: TagsFieldProps) {
  const translate = useTranslations();
  const label = providedLabel ?? translate("taxonomy.tags");
  const placeholder = providedPlaceholder ?? translate("taxonomy.addTag");
  const locale = useAdminLocale();

  const isControlled = typeof value !== "undefined";
  const onChangeRef = useRef(onChangeAction);

  useEffect(() => {
    onChangeRef.current = onChangeAction;
  }, [onChangeAction]);

  const [internalTags, setInternalTags] = useState<TagValue[]>(
    defaultValue ?? [],
  );

  const tags = isControlled ? (value ?? []) : internalTags;

  const [loadingInitial, setLoadingInitial] = useState<boolean>(
    Boolean(entityId && loadEntityTagsAction),
  );
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<
    "taxonomy.tagLoadError" | "taxonomy.tagSaveError" | null
  >(null);
  const savingRef = useRef(false);

  // Managed mode: load initial tags from DB if entityId is provided.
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

        if (cancelled) {
          return;
        }

        // If controlled, notify parent; otherwise store internally.
        if (isControlled) {
          onChangeRef.current?.(loaded);
        } else {
          setInternalTags(loaded);
          onChangeRef.current?.(loaded);
        }
      } catch {
        if (!cancelled) {
          setError("taxonomy.tagLoadError");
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

  const setTags = async (next: TagValue[]) => {
    if (savingRef.current) {
      return;
    }

    setError(null);

    // Update local state (or delegate to controlled parent)
    if (!isControlled) {
      setInternalTags(next);
    }

    // Notify parent callback
    onChangeAction?.(next);

    // Persist changes if managed mode is enabled
    const id = entityId?.trim();

    if (id && persist && updateEntityTagsAction) {
      savingRef.current = true;
      setSaving(true);

      try {
        await updateEntityTagsAction(
          id,
          next.map((t) => t.id),
        );
      } catch {
        if (!isControlled) {
          setInternalTags(tags);
        }

        onChangeAction?.(tags);
        setError("taxonomy.tagSaveError");
      } finally {
        savingRef.current = false;
        setSaving(false);
      }
    }
  };

  return (
    <div className="w-full space-y-1">
      <fieldset disabled={loadingInitial || saving}>
        <TagMultiSelect
          label={label}
          value={tags}
          onChangeAction={(next) => void setTags(next)}
          loadOptionsAction={loadOptionsAction}
          createTagAction={createTagAction}
          placeholder={placeholder}
        />
      </fieldset>
      {error && (
        <p role="alert" className="text-sm text-error">
          {translate(error)}
        </p>
      )}

      {loadingInitial && (
        <div className="text-xs text-base-content/60">
          {translate("taxonomy.loadingTags")}
        </div>
      )}

      {saving && !loadingInitial && (
        <div className="text-xs text-base-content/60">
          {translate("general.saving")}
        </div>
      )}

      {/* Screen reader helper: */}
      <div className="sr-only" aria-live="polite">
        {translate(
          pluralCategory(locale, tags.length) === "one"
            ? "taxonomy.selectedOne"
            : "taxonomy.selectedOther",
          { count: tags.length },
        )}
      </div>
    </div>
  );
}
